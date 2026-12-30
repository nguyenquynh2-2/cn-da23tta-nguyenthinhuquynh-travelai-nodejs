const mongoose = require('mongoose');

const mealPlaceSchema = new mongoose.Schema({
    Ten: { type: String, required: true, unique: true, trim: true },
    Loai: { type: [String], default: [] },
    DiaChi: { type: String, required: true, trim: true },
    Lat: { type: Number, required: true, min: -90, max: 90 },
    Lng: { type: Number, required: true, min: -180, max: 180 },
    ChiPhi: { type: Number, required: true, min: 0 },
    ThoiGian: { type: Number, required: true, min: 1, default: 45 },
    GioMoCua: { type: String, default: '' },
    GioDongCua: { type: String, default: '' },
    MoTa: { type: String, default: '' },
    DiemDanhGia: { type: Number, default: null },
    DiaDiemGanNhat: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.models.MealPlace
    || mongoose.model('MealPlace', mealPlaceSchema, 'meal_places');
