const PersonalItinerary = require('../models/PersonalItinerary');
const mongoose = require('mongoose');

function createDatabaseDays(itinerary) {
    return itinerary.days.map((day, dayIndex) => {
        const destinations = day.filter(stop => !stop.isRest).map((stop, index) => {
            const destination = {
                thu_tu: index + 1,
                ten_doi_tuong: stop.Ten,
                loai_doi_tuong: stop.isMeal ? 'quan_an' : 'dia_diem_du_lich',
                thoi_gian_den_du_kien: stop.arrivalTime,
                thoi_gian_di_chuyen_phut: stop.travelMinutesFromPrevious,
                quang_duong_tu_diem_truoc_km: stop.distanceFromPreviousKm,
                thoi_gian_luu_lai_phut: Math.round(stop.ThoiGian)
            };
            if (mongoose.isValidObjectId(stop._id)) {
                destination.ma_doi_tuong = new mongoose.Types.ObjectId(stop._id);
            }
            return destination;
        });
        const restPlace = day.find(stop => stop.isRest);
        const hotel = {};
        if (restPlace) {
            hotel.ten_khach_san = restPlace.Ten;
            if (mongoose.isValidObjectId(restPlace._id)) {
                hotel.ma_khach_san = new mongoose.Types.ObjectId(restPlace._id);
            }
        }

        return {
            ngay_thu: dayIndex + 1,
            khach_san_dung_chan: hotel,
            danh_sach_diem_den: destinations
        };
    });
}

async function createPersonalItinerary(user, itinerary) {
    const itineraryName = `Lịch trình ${itinerary.dayCount} ngày - ${itinerary.departureAddress}`;
    const savedItinerary = await PersonalItinerary.create({
        ...itinerary,
        ten_lich_trinh: itineraryName,
        nguoi_dung: {
            ma_nguoi_dung: user._id,
            ten_nguoi_dung: user.ten_nguoi_dung || user.ten_dang_nhap
        },
        tong_chi_phi_du_kien: itinerary.totalCost,
        tong_quang_duong_km: itinerary.distance,
        danh_sach_ngay: createDatabaseDays(itinerary),
        ngay_tao_lich_trinh: new Date()
    });
    return savedItinerary.toObject();
}

async function listPreferenceHistory(userId) {
    const itineraries = await PersonalItinerary.find({ 'nguoi_dung.ma_nguoi_dung': userId })
        .select({ days: 1, _id: 0 })
        .sort({ ngay_tao_lich_trinh: -1 })
        .limit(100)
        .lean();
    return itineraries.flatMap(itinerary => itinerary.days || [])
        .flat()
        .filter(stop => stop && !stop.isMeal && !stop.isRest)
        .slice(0, 100)
        .map(stop => ({ Loai: stop.Loai || [], MoTa: stop.MoTa || '' }));
}

function listPersonalItineraries(userId) {
    return PersonalItinerary.find({ 'nguoi_dung.ma_nguoi_dung': userId })
        .sort({ ngay_tao_lich_trinh: -1 })
        .lean();
}

function deletePersonalItinerary(userId, itineraryId) {
    return PersonalItinerary.findOneAndDelete({
        _id: itineraryId,
        'nguoi_dung.ma_nguoi_dung': userId
    }).lean();
}

function renamePersonalItinerary(userId, itineraryId, customName) {
    return PersonalItinerary.findOneAndUpdate({
        _id: itineraryId,
        'nguoi_dung.ma_nguoi_dung': userId
    }, {
        $set: { customName }
    }, {
        new: true,
        runValidators: true
    }).lean();
}

module.exports = {
    createPersonalItinerary,
    listPreferenceHistory,
    listPersonalItineraries,
    deletePersonalItinerary,
    renamePersonalItinerary
};
