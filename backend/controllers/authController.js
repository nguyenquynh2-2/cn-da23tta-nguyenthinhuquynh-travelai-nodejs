const {
    validateCredentials,
    publicUser,
    registerUser,
    authenticateUser,
    createSessionToken,
    requestPasswordReset,
    resetPassword
} = require('../services/authService');

async function register(req, res) {
    const { name, username, email, password } = req.body || {};
    const validationError = validateCredentials({ name, username, email, password }, true);
    if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
    }

    try {
        const user = await registerUser({ name, username, email, password });
        if (!user) {
            return res.status(409).json({ success: false, message: 'Tên đăng nhập này đã được sử dụng.' });
        }
        return res.status(201).json({
            success: true,
            message: 'Đăng ký thành công!',
            user: publicUser(user)
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ success: false, message: 'Tên đăng nhập này đã được sử dụng.' });
        }
        console.error('Lỗi đăng ký tài khoản:', error);
        return res.status(500).json({ success: false, message: 'Không thể đăng ký tài khoản lúc này.' });
    }
}

async function login(req, res) {
    const { username, password } = req.body || {};
    const validationError = validateCredentials({ username, password }, false);
    if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
    }

    try {
        const result = await authenticateUser(username, password);
        if (result.status === 'inactive') {
            return res.status(403).json({ success: false, message: 'Tài khoản này hiện đang bị khóa.' });
        }
        if (result.status === 'invalid') {
            return res.status(401).json({ success: false, message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
        }

        const token = await createSessionToken(result.user);
        return res.status(200).json({
            success: true,
            message: 'Đăng nhập thành công!',
            user: publicUser(result.user),
            token
        });
    } catch (error) {
        console.error('Lỗi đăng nhập:', error);
        return res.status(500).json({ success: false, message: 'Không thể đăng nhập lúc này.' });
    }
}

async function forgotPassword(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ email hợp lệ.' });
    }

    try {
        await requestPasswordReset(email);
        return res.status(200).json({
            success: true,
            message: 'Nếu email đã đăng ký, hướng dẫn đặt lại mật khẩu sẽ được gửi đến hộp thư của bạn.'
        });
    } catch (error) {
        console.error('Không thể gửi email đặt lại mật khẩu:', error);
        return res.status(503).json({
            success: false,
            message: 'Dịch vụ email hiện không khả dụng. Vui lòng thử lại sau.'
        });
    }
}

async function completePasswordReset(req, res) {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
        return res.status(400).json({ success: false, message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({ success: false, message: 'Mật khẩu mới phải có từ 8 đến 128 ký tự.' });
    }

    try {
        const result = await resetPassword(token, password);
        if (result.status !== 'reset') {
            return res.status(400).json({ success: false, message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' });
        }
        return res.status(200).json({
            success: true,
            message: 'Đã đặt lại mật khẩu. Vui lòng đăng nhập.',
            data: { userId: result.userId }
        });
    } catch (error) {
        console.error('Không thể đặt lại mật khẩu:', error);
        return res.status(500).json({ success: false, message: 'Không thể đặt lại mật khẩu lúc này.' });
    }
}

module.exports = { register, login, forgotPassword, completePasswordReset };
