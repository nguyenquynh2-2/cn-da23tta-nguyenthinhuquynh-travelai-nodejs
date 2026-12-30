const mongoose = require('mongoose');

const accommodationSchema = new mongoose.Schema({
    Ten: { type: String, required: true, unique: true, trim: true },
    LoaiHinh: { type: String, default: '' },
    HangSao: { type: String, default: '' },
    DiaChi: { type: String, required: true, trim: true },
    Lat: { type: Number, required: true, min: -90, max: 90 },
    Lng: { type: Number, required: true, min: -180, max: 180 },
    GiaPhong: { type: String, default: '' },
    GiaPhongDon: { type: String, default: '' },
    GiaPhongDoi: { type: String, default: '' },
    GiaPhongTrungBinh: { type: Number, required: true, min: 0 },
    GiaPhongDoiTrungBinh: { type: Number, required: true, min: 0 },
    GioNhanPhong: { type: String, default: '14:00' },
    GioTraPhong: { type: String, default: '12:00' },
    TienIch: { type: String, default: '' },
    DiemDanhGia: { type: Number, default: null }
}, { timestamps: true });

module.exports = mongoose.models.Accommodation
    || mongoose.model('Accommodation', accommodationSchema, 'accommodations');
