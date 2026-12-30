const { getMealPlaces } = require('../services/mealService');

async function listMealPlaces(req, res) {
    try {
        const mealPlaces = await getMealPlaces();
        return res.status(200).json({ success: true, data: mealPlaces });
    } catch (error) {
        console.error('Lỗi đọc dữ liệu quán ăn:', error);
        return res.status(500).json({
            success: false,
            message: 'Không thể tải dữ liệu quán ăn lúc này.'
        });
    }
}

module.exports = { listMealPlaces };
