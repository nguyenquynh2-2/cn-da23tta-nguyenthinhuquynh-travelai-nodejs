const mongoose = require('mongoose');

const personalItinerarySchema = new mongoose.Schema({
    ten_lich_trinh: { type: String, required: true },
    customName: { type: String, trim: true, maxlength: 80, default: '' },
    nguoi_dung: {
        ma_nguoi_dung: { type: mongoose.Schema.Types.ObjectId, ref: 'NguoiDung', required: true },
        ten_nguoi_dung: { type: String, required: true }
    },
    tong_chi_phi_du_kien: { type: Number, required: true, min: 0 },
    tong_quang_duong_km: { type: Number, required: true, min: 0 },
    danh_sach_ngay: { type: mongoose.Schema.Types.Mixed, required: true },
    ngay_tao_lich_trinh: { type: Date, required: true, default: Date.now },
    departureAddress: { type: String, required: true, maxlength: 200 },
    departureLocation: {
        Lat: { type: Number, required: true, min: -90, max: 90 },
        Lng: { type: Number, required: true, min: -180, max: 180 }
    },
    departureTime: { type: String, required: true },
    travelSpeedKph: { type: Number, required: true, min: 5, max: 120, default: 30 },
    travelStartDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    dayCount: { type: Number, required: true, min: 1, max: 14 },
    budget: { type: Number, required: true, min: 200000, max: 10000000 },
    interests: { type: [String], default: [] },
    days: { type: mongoose.Schema.Types.Mixed, required: true },
    attractionCost: { type: Number, required: true, min: 0 },
    mealCost: { type: Number, required: true, min: 0 },
    accommodationCost: { type: Number, required: true, min: 0 },
    averageRoomPrice: { type: Number, required: true, min: 0 },
    totalCost: { type: Number, required: true, min: 0 },
    distance: { type: Number, required: true, min: 0 },
    firstLegDistance: { type: Number, required: true, min: 0 }
}, {
    collection: 'lich_trinh_du_lich',
    timestamps: true,
    versionKey: false
});

module.exports = mongoose.models.PersonalItinerary
    || mongoose.model('PersonalItinerary', personalItinerarySchema);
