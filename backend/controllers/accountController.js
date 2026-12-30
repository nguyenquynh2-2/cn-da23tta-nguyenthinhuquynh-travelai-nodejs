const {
    changeUserPassword,
    updateUserAvatar
} = require('../services/accountService');
const { requestPasswordReset } = require('../services/passwordResetService');

const AVATAR_PATTERN = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

function accountErrorResponse(res, status) {
    const responses = {
        'not-found': [404, 'Không tìm thấy tài khoản.'],
        inactive: [403, 'Tài khoản này hiện đang bị khóa.'],
        'invalid-password': [401, 'Mật khẩu hiện tại không chính xác.'],
        'same-password': [400, 'Mật khẩu mới phải khác mật khẩu hiện tại.']
    };
    const [statusCode, message] = responses[status];
    return res.status(statusCode).json({ success: false, message });
}

async function changePassword(req, res) {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !currentPassword) {
        return res.status(400).json({ success: false, message: 'Vui lòng nhập mật khẩu hiện tại.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
        return res.status(400).json({
            success: false,
            message: 'Mật khẩu mới phải có từ 8 đến 128 ký tự.'
        });
    }

    try {
        const result = await changeUserPassword({
            userId: req.accountUser._id,
            currentPassword,
            newPassword
        });
        if (result.status !== 'updated') return accountErrorResponse(res, result.status);
        return res.status(200).json({ success: true, message: 'Đổi mật khẩu thành công.' });
    } catch (error) {
        console.error('Lỗi đổi mật khẩu:', error);
        return res.status(500).json({ success: false, message: 'Không thể đổi mật khẩu lúc này.' });
    }
}

async function sendPasswordResetLink(req, res) {
    try {
        const result = await requestPasswordReset(req.accountUser.email);
        if (result.status !== 'sent') {
            return res.status(500).json({ success: false, message: 'Không thể gửi liên kết đặt lại mật khẩu.' });
        }
        return res.status(200).json({
            success: true,
            message: 'Đã gửi liên kết đặt lại mật khẩu đến email tài khoản. Liên kết có hiệu lực trong 15 phút.'
        });
    } catch (error) {
        console.error('Không thể gửi liên kết đặt lại mật khẩu từ tài khoản:', error);
        return res.status(503).json({
            success: false,
            message: 'Không thể gửi email lúc này. Vui lòng thử lại sau.'
        });
    }
}

async function updateAvatar(req, res) {
    const { avatar } = req.body || {};

    const match = typeof avatar === 'string' && avatar.length <= 900000
        ? avatar.match(AVATAR_PATTERN)
        : null;
    if (!match || match[1].length % 4 !== 0 || Buffer.from(match[1], 'base64').length === 0) {
        return res.status(400).json({
            success: false,
            message: 'Ảnh đại diện phải là JPG, PNG hoặc WebP và không vượt quá dung lượng cho phép.'
        });
    }

    try {
        const result = await updateUserAvatar({ userId: req.accountUser._id, avatar });
        if (result.status !== 'updated') return accountErrorResponse(res, result.status);
        return res.status(200).json({
            success: true,
            message: 'Cập nhật ảnh đại diện thành công.',
            data: { avatar: result.avatar }
        });
    } catch (error) {
        console.error('Lỗi cập nhật ảnh đại diện:', error);
        return res.status(500).json({ success: false, message: 'Không thể cập nhật ảnh đại diện lúc này.' });
    }
}

module.exports = { changePassword, sendPasswordResetLink, updateAvatar };
