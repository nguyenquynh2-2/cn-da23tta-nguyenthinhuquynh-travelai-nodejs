const crypto = require('crypto');
const User = require('../models/User');
const { hashPassword } = require('../utils/password');
const emailService = require('./emailService');

const PASSWORD_RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const PASSWORD_RESET_TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

function hashPasswordResetToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

async function requestPasswordReset(email) {
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !user.trang_thai_tai_khoan) return { status: 'not-found' };

    const token = crypto.randomBytes(32).toString('hex');
    user.password_reset_token_hash = hashPasswordResetToken(token);
    user.password_reset_expires_at = new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS);
    await user.save();

    try {
        await emailService.sendPasswordResetEmail({ to: user.email, token });
    } catch (error) {
        user.password_reset_token_hash = null;
        user.password_reset_expires_at = null;
        await user.save();
        throw error;
    }

    return { status: 'sent' };
}

async function resetPassword(token, password) {
    if (typeof token !== 'string' || !PASSWORD_RESET_TOKEN_PATTERN.test(token)) {
        return { status: 'invalid-token' };
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return { status: 'invalid-password' };
    }

    const tokenHash = hashPasswordResetToken(token);
    const tokenCriteria = {
        password_reset_token_hash: tokenHash,
        password_reset_expires_at: { $gt: new Date() },
        trang_thai_tai_khoan: true
    };
    const user = await User.findOne(tokenCriteria).select('_id');

    if (!user) return { status: 'invalid-token' };

    const passwordHash = await hashPassword(password);
    const result = await User.updateOne({
        _id: user._id,
        password_reset_token_hash: tokenHash,
        password_reset_expires_at: { $gt: new Date() },
        trang_thai_tai_khoan: true
    }, {
        $set: {
            mat_khau: passwordHash,
            password_reset_token_hash: null,
            password_reset_expires_at: null,
            session_token_hash: null,
            session_expires_at: null
        }
    });
    if (result.modifiedCount !== 1) return { status: 'invalid-token' };
    return { status: 'reset', userId: user._id.toString() };
}

module.exports = {
    PASSWORD_RESET_TOKEN_TTL_MS,
    hashPasswordResetToken,
    requestPasswordReset,
    resetPassword
};
