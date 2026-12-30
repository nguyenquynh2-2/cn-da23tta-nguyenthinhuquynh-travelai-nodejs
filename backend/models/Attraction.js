const mongoose = require('mongoose');

const attractionSchema = new mongoose.Schema({
    Ten: { type: String, required: true, unique: true, trim: true },
    Loai: { type: [String], default: [] },
    LoaiChinh: { type: String, required: true, trim: true },
    DiaChi: { type: String, required: true, trim: true },
    ThoiGian: { type: Number, required: true, min: 0 },
    ChiPhi: { type: Number, required: true, min: 0, default: 0 },
    MoTa: { type: String, default: '' },
    Lat: { type: Number, required: true, min: -90, max: 90 },
    Lng: { type: Number, required: true, min: -180, max: 180 },
    GioMoCua: { type: String, default: '' },
    GioDongCua: { type: String, default: '' },
    DiemDanhGia: { type: Number, default: null }
}, { timestamps: true });

module.exports = mongoose.models.Attraction
    || mongoose.model('Attraction', attractionSchema, 'attractions');
