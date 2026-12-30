const { findLocation, findNearbyAddress } = require('../services/geocodingService');

async function geocodeDeparture(req, res) {
    try {
        const location = await findLocation(String(req.query.query || ''));
        if (!location) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy địa chỉ xuất phát. Hãy thử nhập địa chỉ cụ thể hơn hoặc tọa độ GPS.'
            });
        }
        return res.status(200).json({ success: true, data: location });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        console.error('Lỗi tra cứu tọa độ nơi xuất phát:', error);
        return res.status(502).json({
            success: false,
            message: 'Không thể tra cứu địa chỉ qua Photon lúc này. Hãy kiểm tra kết nối Internet rồi thử lại.'
        });
    }
}

async function reverseGeocodeDeparture(req, res) {
    try {
        const latitude = Number(req.query.lat);
        const longitude = Number(req.query.lon);
        const location = await findNearbyAddress(latitude, longitude);
        if (!location) {
            return res.status(404).json({
                success: false,
                message: 'Không tìm thấy tên địa điểm hoặc khu vực gần vị trí GPS này.'
            });
        }
        return res.status(200).json({ success: true, data: location });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        console.error('Lỗi tra cứu khu vực từ tọa độ GPS:', error);
        return res.status(502).json({
            success: false,
            message: 'Không thể tra cứu khu vực GPS lúc này. Hãy thử lại sau.'
        });
    }
}

module.exports = { geocodeDeparture, reverseGeocodeDeparture };
