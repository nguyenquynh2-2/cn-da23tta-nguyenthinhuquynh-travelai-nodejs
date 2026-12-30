const mongoose = require('mongoose');
const connectDatabase = require('../config/database');
const { seedTravelData } = require('../services/seedTravelDataService');

async function main() {
    try {
        await connectDatabase();
        const counts = await seedTravelData();
        console.log(
            `Đã đồng bộ dữ liệu: ${counts.attractions} địa điểm, `
            + `${counts.accommodations} nơi ở, ${counts.meals} quán ăn.`
        );
    } finally {
        await mongoose.disconnect();
    }
}

main().catch(error => {
    console.error('Không thể nạp dữ liệu du lịch:', error);
    process.exitCode = 1;
});
