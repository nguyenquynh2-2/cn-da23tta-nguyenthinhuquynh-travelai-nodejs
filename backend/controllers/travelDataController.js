const { getTravelData } = require('../services/travelDataService');

async function listTravelData(req, res) {
    try {
        const data = await getTravelData();
        return res.status(200).json({ success: true, data });
    } catch (error) {
        console.error('Lỗi đọc dữ liệu du lịch từ MongoDB:', error);
        return res.status(500).json({
            success: false,
            message: 'Không thể tải dữ liệu du lịch từ MongoDB.'
        });
    }
}

module.exports = { listTravelData };
