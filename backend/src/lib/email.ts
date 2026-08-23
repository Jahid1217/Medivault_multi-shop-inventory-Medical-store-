import net from 'net';
import tls from 'tls';

type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

function envValue(...names: string[]) {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return '';
}

const SMTP_HOST = envValue('SMTP_HOST');
const SMTP_PORT = Number(envValue('SMTP_PORT') || 587);
const SMTP_USER = envValue('SMTP_USER');
const SMTP_PASS = envValue('SMTP_PASS', 'SMTP_PASSWORD').replace(/\s+/g, '');
const SMTP_FROM = envValue('SMTP_FROM', 'SMTP_FROM_EMAIL') || SMTP_USER || 'no-reply@medivault.local';
const SMTP_SECURE = envValue('SMTP_SECURE') === 'true';
const SMTP_STARTTLS = envValue('SMTP_STARTTLS') !== 'false';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char] || char));
}

function dotStuff(value: string) {
  return value.replace(/\r?\n\./g, '\r\n..').replace(/\r?\n/g, '\r\n');
}

async function readResponse(socket: net.Socket | tls.TLSSocket) {
  return new Promise<string>((resolve, reject) => {
    let data = '';
    const onData = (chunk: Buffer) => {
      data += chunk.toString('utf8');
      const lines = data.split(/\r?\n/).filter(Boolean);
      const last = lines[lines.length - 1];
      if (last && /^\d{3} /.test(last)) {
        cleanup();
        resolve(data);
      }
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      socket.off('data', onData);
      socket.off('error', onError);
    };
    socket.on('data', onData);
    socket.on('error', onError);
  });
}

async function sendCommand(socket: net.Socket | tls.TLSSocket, command: string, expected: number[]) {
  socket.write(`${command}\r\n`);
  const response = await readResponse(socket);
  const code = Number(response.slice(0, 3));
  if (!expected.includes(code)) {
    throw new Error(`SMTP command failed: ${response.trim()}`);
  }
  return response;
}

async function connectSmtp() {
  const socket = SMTP_SECURE
    ? tls.connect(SMTP_PORT, SMTP_HOST!)
    : net.connect(SMTP_PORT, SMTP_HOST!);
  socket.setTimeout(15000);

  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('error', reject);
  });
  await readResponse(socket);
  await sendCommand(socket, `EHLO ${process.env.SMTP_HELO || 'medivault.local'}`, [250]);

  if (!SMTP_SECURE && SMTP_STARTTLS) {
    await sendCommand(socket, 'STARTTLS', [220]);
    const secureSocket = tls.connect({ socket, servername: SMTP_HOST });
    secureSocket.setTimeout(15000);
    await new Promise<void>((resolve, reject) => {
      secureSocket.once('secureConnect', resolve);
      secureSocket.once('error', reject);
    });
    await sendCommand(secureSocket, `EHLO ${process.env.SMTP_HELO || 'medivault.local'}`, [250]);
    return secureSocket;
  }

  return socket;
}

export async function sendMail(message: MailMessage) {
  if (!SMTP_HOST) {
    console.log('SMTP_HOST is not configured. Password recovery email content:', {
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
    return;
  }

  const socket = await connectSmtp();
  try {
    if (SMTP_USER && SMTP_PASS) {
      await sendCommand(socket, 'AUTH LOGIN', [334]);
      await sendCommand(socket, Buffer.from(SMTP_USER).toString('base64'), [334]);
      await sendCommand(socket, Buffer.from(SMTP_PASS).toString('base64'), [235]);
    }

    const boundary = `medivault-${Date.now()}`;
    const body = [
      `From: ${SMTP_FROM}`,
      `To: ${message.to}`,
      `Subject: ${message.subject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      message.text,
      `--${boundary}`,
      'Content-Type: text/html; charset=utf-8',
      '',
      message.html,
      `--${boundary}--`,
      '',
    ].join('\r\n');

    await sendCommand(socket, `MAIL FROM:<${SMTP_FROM}>`, [250]);
    await sendCommand(socket, `RCPT TO:<${message.to}>`, [250, 251]);
    await sendCommand(socket, 'DATA', [354]);
    socket.write(`${dotStuff(body)}\r\n.\r\n`);
    await readResponse(socket);
    await sendCommand(socket, 'QUIT', [221]);
  } finally {
    socket.end();
  }
}

export function recoveryEmailTemplate(recoveryUrl: string) {
  const safeUrl = escapeHtml(recoveryUrl);
  return {
    subject: 'Your MediVault recovery link',
    text: `Use this link to access your MediVault account and change your password. It expires in 5 minutes: ${recoveryUrl}`,
    html: `<p>Use this link to access your MediVault account and change your password. It expires in 5 minutes.</p><p><a href="${safeUrl}">Open recovery link</a></p>`,
  };
}
