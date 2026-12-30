const mongoose = require('mongoose');
const TravelUtils = require('../../frontend/js/travel-utils');
const {
    createPersonalItinerary,
    listPreferenceHistory,
    listPersonalItineraries,
    deletePersonalItinerary,
    renamePersonalItinerary
} = require('../services/personalItineraryService');

function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function isValidTravelStartDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year
        && date.getUTCMonth() === month - 1
        && date.getUTCDate() === day;
}

function validateItineraryName(value) {
    if (typeof value !== 'string') return null;
    const name = value.trim();
    return name && name.length <= 80 ? name : null;
}

function sanitizeStop(stop) {
    if (!isRecord(stop)
        || typeof stop.Ten !== 'string' || !stop.Ten.trim() || stop.Ten.length > 200
        || typeof stop.DiaChi !== 'string' || stop.DiaChi.length > 500
        || typeof stop.arrivalTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(stop.arrivalTime)
        || !Number.isInteger(stop.travelMinutesFromPrevious)
        || stop.travelMinutesFromPrevious < 0 || stop.travelMinutesFromPrevious > 1440
        || !isFiniteNumber(stop.distanceFromPreviousKm)
        || stop.distanceFromPreviousKm < 0 || stop.distanceFromPreviousKm > 1000
        || !isFiniteNumber(stop.Lat) || stop.Lat < -90 || stop.Lat > 90
        || !isFiniteNumber(stop.Lng) || stop.Lng < -180 || stop.Lng > 180
        || !isFiniteNumber(stop.ThoiGian) || stop.ThoiGian < 0
        || !isFiniteNumber(stop.ChiPhi) || stop.ChiPhi < 0) {
        return null;
    }

    return {
        Ten: stop.Ten.trim(),
        DiaChi: stop.DiaChi,
        Lat: stop.Lat,
        Lng: stop.Lng,
        Loai: Array.isArray(stop.Loai) ? stop.Loai.filter(type => typeof type === 'string').slice(0, 10) : [],
        LoaiChinh: typeof stop.LoaiChinh === 'string' ? stop.LoaiChinh.slice(0, 80) : '',
        MoTa: typeof stop.MoTa === 'string' ? stop.MoTa.slice(0, 1000) : '',
        GioMoCua: typeof stop.GioMoCua === 'string' ? stop.GioMoCua.slice(0, 40) : '',
        GioDongCua: typeof stop.GioDongCua === 'string' ? stop.GioDongCua.slice(0, 40) : '',
        ThoiGian: stop.ThoiGian,
        ChiPhi: stop.ChiPhi,
        arrivalTime: stop.arrivalTime,
        travelMinutesFromPrevious: stop.travelMinutesFromPrevious,
        distanceFromPreviousKm: stop.distanceFromPreviousKm,
        GiaPhong: typeof stop.GiaPhong === 'string' ? stop.GiaPhong.slice(0, 100) : '',
        GioNhanPhong: typeof stop.GioNhanPhong === 'string' ? stop.GioNhanPhong.slice(0, 20) : '',
        isMeal: stop.isMeal === true,
        isBreakfast: stop.isBreakfast === true,
        isContinuation: stop.isContinuation === true,
        isRest: stop.isRest === true
    };
}

function validateItinerary(body) {
    if (!isRecord(body)
        || typeof body.departureAddress !== 'string'
        || !body.departureAddress.trim()
        || body.departureAddress.length > 200
        || !isRecord(body.departureLocation)
        || !isFiniteNumber(body.departureLocation.Lat)
        || body.departureLocation.Lat < -90 || body.departureLocation.Lat > 90
        || !isFiniteNumber(body.departureLocation.Lng)
        || body.departureLocation.Lng < -180 || body.departureLocation.Lng > 180
        || typeof body.departureTime !== 'string'
        || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.departureTime)
        || !isFiniteNumber(body.travelSpeedKph) || body.travelSpeedKph < 5 || body.travelSpeedKph > 120
        || (body.travelStartDate !== undefined && !isValidTravelStartDate(body.travelStartDate))
        || !Number.isInteger(body.dayCount) || body.dayCount < 1 || body.dayCount > 14
        || !isFiniteNumber(body.budget) || body.budget < 200000 || body.budget > 10000000
        || !Array.isArray(body.days) || body.days.length !== body.dayCount
        || !Array.isArray(body.interests)
        || body.interests.some(interest => typeof interest !== 'string')
        || ['attractionCost', 'mealCost', 'accommodationCost', 'averageRoomPrice', 'totalCost', 'distance', 'firstLegDistance']
            .some(field => !isFiniteNumber(body[field]) || body[field] < 0)) {
        return null;
    }

    const days = [];
    let stopCount = 0;
    for (const day of body.days) {
        if (!Array.isArray(day)) return null;
        const sanitizedDay = [];
        for (const stop of day) {
            stopCount += 1;
            const sanitizedStop = sanitizeStop(stop);
            if (!sanitizedStop || stopCount > 100) return null;
            sanitizedDay.push(sanitizedStop);
        }
        days.push(sanitizedDay);
    }

    const itinerary = {
        departureAddress: body.departureAddress.trim(),
        departureLocation: {
            Lat: body.departureLocation.Lat,
            Lng: body.departureLocation.Lng
        },
        departureTime: body.departureTime,
        travelSpeedKph: body.travelSpeedKph,
        travelStartDate: body.travelStartDate || new Date().toISOString().slice(0, 10),
        dayCount: body.dayCount,
        budget: body.budget,
        interests: body.interests.slice(0, 20),
        days,
        attractionCost: body.attractionCost,
        mealCost: body.mealCost,
        accommodationCost: body.accommodationCost,
        averageRoomPrice: body.averageRoomPrice,
        totalCost: body.totalCost,
        distance: body.distance,
        firstLegDistance: body.firstLegDistance
    };
    let validSchedule;
    try {
        validSchedule = itinerary.days.every(day => {
            let currentMinutes = TravelUtils.parseClockTime(itinerary.departureTime);
            return day.every(stop => {
                const expectedTravelMinutes = TravelUtils.estimateTravelMinutes(
                    stop.distanceFromPreviousKm,
                    itinerary.travelSpeedKph
                );
                if (stop.travelMinutesFromPrevious !== expectedTravelMinutes) return false;
                const visit = TravelUtils.simulateVisit(
                    stop,
                    currentMinutes + expectedTravelMinutes,
                    stop.isRest ? 0 : stop.ThoiGian
                );
                if (visit.violatesHours
                    || TravelUtils.formatClockTime(visit.arrivalMinutes) !== stop.arrivalTime) return false;
                currentMinutes = visit.finishMinutes;
                return true;
            });
        });
    } catch (error) {
        if (error instanceof RangeError) return null;
        throw error;
    }
    return validSchedule ? itinerary : null;
}

async function listItineraries(req, res) {
    try {
        const itineraries = await listPersonalItineraries(req.accountUser._id);
        return res.status(200).json({ success: true, data: itineraries });
    } catch (error) {
        console.error('Lỗi đọc lịch sử lịch trình cá nhân:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải lịch sử lịch trình.' });
    }
}

async function getPreferenceHistory(req, res) {
    try {
        const history = await listPreferenceHistory(req.accountUser._id);
        return res.status(200).json({ success: true, data: history });
    } catch (error) {
        console.error('Lỗi đọc lịch sử sở thích từ lịch trình đã lưu:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải lịch sử gợi ý.' });
    }
}

async function saveItinerary(req, res) {
    const itinerary = validateItinerary(req.body);
    if (!itinerary) {
        return res.status(400).json({ success: false, message: 'Thông tin lịch trình không hợp lệ.' });
    }

    try {
        const savedItinerary = await createPersonalItinerary(req.accountUser, itinerary);
        return res.status(201).json({ success: true, data: savedItinerary });
    } catch (error) {
        console.error('Lỗi lưu lịch trình cá nhân:', error);
        return res.status(500).json({ success: false, message: 'Không thể lưu lịch trình vào lịch sử.' });
    }
}

async function removeItinerary(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: 'Mã lịch trình không hợp lệ.' });
    }

    try {
        const deletedItinerary = await deletePersonalItinerary(req.accountUser._id, req.params.id);
        if (!deletedItinerary) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy lịch trình trong tài khoản này.' });
        }
        return res.status(200).json({ success: true, message: 'Đã xóa lịch trình khỏi lịch sử.' });
    } catch (error) {
        console.error('Lỗi xóa lịch trình cá nhân:', error);
        return res.status(500).json({ success: false, message: 'Không thể xóa lịch trình lúc này.' });
    }
}

async function renameItinerary(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: 'Mã lịch trình không hợp lệ.' });
    }

    const customName = validateItineraryName(req.body && req.body.customName);
    if (!customName) {
        return res.status(400).json({
            success: false,
            message: 'Tên lịch trình không được để trống và tối đa 80 ký tự.'
        });
    }

    try {
        const itinerary = await renamePersonalItinerary(req.accountUser._id, req.params.id, customName);
        if (!itinerary) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy lịch trình trong tài khoản này.' });
        }
        return res.status(200).json({ success: true, data: itinerary });
    } catch (error) {
        console.error('Lỗi đổi tên lịch trình cá nhân:', error);
        return res.status(500).json({ success: false, message: 'Không thể đổi tên lịch trình lúc này.' });
    }
}

module.exports = {
    listItineraries,
    getPreferenceHistory,
    saveItinerary,
    removeItinerary,
    renameItinerary,
    validateItinerary,
    validateItineraryName
};
