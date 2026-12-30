const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
    register,
    login,
    forgotPassword,
    completePasswordReset
} = require('../controllers/authController');

const router = express.Router();

const passwordResetRequestLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Bạn đã yêu cầu quá nhiều lần. Vui lòng thử lại sau 15 phút.' }
});
const passwordResetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Bạn đã thử đặt lại mật khẩu quá nhiều lần. Vui lòng thử lại sau.' }
});

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', passwordResetRequestLimiter, forgotPassword);
router.post('/reset-password', passwordResetLimiter, completePasswordReset);

module.exports = router;
