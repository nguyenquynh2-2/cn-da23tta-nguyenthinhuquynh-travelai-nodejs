const User = require('../models/User');
const { hashPassword, verifyPassword } = require('../utils/password');

async function changeUserPassword({ userId, currentPassword, newPassword }) {
    const user = await User.findById(userId).select('+mat_khau');
    if (!user) return { status: 'not-found' };
    if (!user.trang_thai_tai_khoan) return { status: 'inactive' };
    if (!await verifyPassword(currentPassword, user.mat_khau)) return { status: 'invalid-password' };
    if (await verifyPassword(newPassword, user.mat_khau)) return { status: 'same-password' };

    user.mat_khau = await hashPassword(newPassword);
    await user.save();
    return { status: 'updated' };
}

async function updateUserAvatar({ userId, avatar }) {
    const user = await User.findById(userId);
    if (!user) return { status: 'not-found' };
    if (!user.trang_thai_tai_khoan) return { status: 'inactive' };

    user.anh_dai_dien = avatar;
    await user.save();
    return { status: 'updated', avatar: user.anh_dai_dien };
}

module.exports = { changeUserPassword, updateUserAvatar };
