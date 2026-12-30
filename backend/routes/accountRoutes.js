const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
    changePassword,
    sendPasswordResetLink,
    updateAvatar
} = require('../controllers/accountController');
const requireSession = require('../middleware/requireSession');

const router = express.Router();

const passwordResetEmailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 3,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Bạn đã yêu cầu quá nhiều lần. Vui lòng thử lại sau 15 phút.' }
});

router.put('/password', requireSession, changePassword);
router.post('/password-reset', requireSession, passwordResetEmailLimiter, sendPasswordResetLink);
router.put('/avatar', requireSession, updateAvatar);

module.exports = router;
