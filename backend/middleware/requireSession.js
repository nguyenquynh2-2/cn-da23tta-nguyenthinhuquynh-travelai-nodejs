const crypto = require('crypto');
const User = require('../models/User');

async function requireSession(req, res, next) {
    const authorization = req.get('authorization') || '';
    const match = authorization.match(/^Bearer ([a-f0-9]{64})$/i);
    if (!match) {
        return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    }

    try {
        const tokenHash = crypto.createHash('sha256').update(match[1]).digest('hex');
        const user = await User.findOne({
            session_token_hash: tokenHash,
            session_expires_at: { $gt: new Date() },
            trang_thai_tai_khoan: true
        });
        if (!user) {
            return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
        }

        req.accountUser = user;
        return next();
    } catch (error) {
        console.error('Lỗi xác thực phiên đăng nhập:', error);
        return res.status(500).json({ success: false, message: 'Không thể xác thực phiên đăng nhập.' });
    }
}

module.exports = requireSession;
