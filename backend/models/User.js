const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    ten_nguoi_dung: { type: String, required: true, trim: true, maxlength: 100 },
    ten_dang_nhap: { type: String, required: true, lowercase: true, trim: true, minlength: 3, maxlength: 30 },
    email: { type: String, required: true, lowercase: true, trim: true },
    mat_khau: { type: String, required: true, select: false },
    anh_dai_dien: { type: String, default: '', maxlength: 900000 },
    session_token_hash: { type: String, select: false },
    session_expires_at: { type: Date, select: false },
    password_reset_token_hash: { type: String, select: false },
    password_reset_expires_at: { type: Date, select: false },
    so_dien_thoai: { type: String },
    ngay_tao_tai_khoan: { type: Date, required: true, default: Date.now },
    trang_thai_tai_khoan: { type: Boolean, required: true, default: true }
});

module.exports = mongoose.model('NguoiDung', userSchema, 'nguoi_dung');
