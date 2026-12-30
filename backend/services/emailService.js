const nodemailer = require('nodemailer');

function getEmailConfiguration() {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER;
    const password = process.env.SMTP_PASS;
    const from = process.env.SMTP_FROM || user;
    const frontendAuthUrl = process.env.FRONTEND_AUTH_URL;

    if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !from || !frontendAuthUrl) {
        throw new Error('Thiếu cấu hình SMTP_HOST, SMTP_PORT, SMTP_FROM hoặc FRONTEND_AUTH_URL.');
    }
    if ((user && !password) || (!user && password)) {
        throw new Error('SMTP_USER và SMTP_PASS cần được cấu hình cùng nhau.');
    }

    const authUrl = new URL(frontendAuthUrl);
    const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(authUrl.hostname);
    if (!['http:', 'https:'].includes(authUrl.protocol)
        || (authUrl.protocol !== 'https:' && !isLocalHost)) {
        throw new Error('FRONTEND_AUTH_URL phải dùng HTTPS, trừ môi trường localhost.');
    }

    return {
        host,
        port,
        secure: process.env.SMTP_SECURE === 'true',
        auth: user ? { user, pass: password } : undefined,
        from,
        authUrl
    };
}

async function sendPasswordResetEmail({ to, token }) {
    const configuration = getEmailConfiguration();
    const resetUrl = new URL(configuration.authUrl);
    resetUrl.searchParams.set('mode', 'reset');
    resetUrl.searchParams.set('token', token);
    const resetLink = resetUrl.toString();
    const escapedResetLink = resetLink
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const transporter = nodemailer.createTransport({
        host: configuration.host,
        port: configuration.port,
        secure: configuration.secure,
        auth: configuration.auth
    });

    await transporter.sendMail({
        from: configuration.from,
        to,
        subject: 'Đặt lại mật khẩu Vĩnh Long TravelAI',
        text: `Mở liên kết sau để đặt lại mật khẩu (liên kết hết hạn sau 15 phút): ${resetLink}`,
        html: `<p>Bạn vừa yêu cầu đặt lại mật khẩu.</p>
            <p><a href="${escapedResetLink}">Đặt lại mật khẩu</a></p>
            <p>Liên kết sẽ hết hạn sau 15 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`
    });
}

module.exports = { sendPasswordResetEmail };
