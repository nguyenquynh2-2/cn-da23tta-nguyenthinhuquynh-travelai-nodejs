const User = require('../models/User');
const crypto = require('crypto');
const { hashPassword, verifyPassword } = require('../utils/password');
const {
    requestPasswordReset,
    resetPassword
} = require('./passwordResetService');

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,30}$/;

function normalizeUsername(username) {
    return username.trim().toLowerCase();
}

function validateCredentials({ name, username, email, password }, includeName) {
    if (includeName && (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100)) {
        return 'Vui lòng nhập họ tên từ 2 đến 100 ký tự.';
    }
    if (typeof username !== 'string' || !USERNAME_PATTERN.test(username.trim())) {
        return 'Tên đăng nhập cần từ 3 đến 30 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.';
    }
    if (includeName && (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        return 'Vui lòng nhập địa chỉ email hợp lệ.';
    }
    if (typeof password !== 'string' || password.length === 0 || (includeName && password.length < 8)) {
        return includeName ? 'Mật khẩu phải có ít nhất 8 ký tự.' : 'Vui lòng nhập mật khẩu.';
    }
    return null;
}

function publicUser(user) {
    return {
        id: user._id.toString(),
        name: user.ten_nguoi_dung,
        username: user.ten_dang_nhap,
        email: user.email,
        avatar: user.anh_dai_dien || ''
    };
}

async function registerUser({ name, username, email, password }) {
    const normalizedUsername = normalizeUsername(username);
    const existingUser = await User.findOne({ ten_dang_nhap: normalizedUsername });
    if (existingUser) return null;

    return User.create({
        ten_nguoi_dung: name.trim(),
        ten_dang_nhap: normalizedUsername,
        email: email.trim().toLowerCase(),
        mat_khau: await hashPassword(password),
        ngay_tao_tai_khoan: new Date(),
        trang_thai_tai_khoan: true
    });
}

async function authenticateUser(username, password) {
    const user = await User.findOne({ ten_dang_nhap: normalizeUsername(username) }).select('+mat_khau');
    if (!user) return { status: 'invalid' };
    if (!user.trang_thai_tai_khoan) return { status: 'inactive' };

    const validPassword = await verifyPassword(password, user.mat_khau);
    if (!validPassword) return { status: 'invalid' };

    return { status: 'authenticated', user };
}

async function createSessionToken(user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.session_token_hash = crypto.createHash('sha256').update(token).digest('hex');
    user.session_expires_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await user.save();
    return token;
}

module.exports = {
    validateCredentials,
    publicUser,
    registerUser,
    authenticateUser,
    createSessionToken,
    requestPasswordReset,
    resetPassword,
    normalizeUsername
};
