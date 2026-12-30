require('dotenv').config();

const app = require('./app');
const connectDatabase = require('./config/database');
const { migrateUsernames } = require('./services/userMigrationService');
const Attraction = require('./models/Attraction');
const Accommodation = require('./models/Accommodation');
const MealPlace = require('./models/MealPlace');
const port = process.env.PORT || 5004;

async function startServer() {
    await connectDatabase();
    console.log('Đã kết nối MongoDB thành công!');

    const migration = await migrateUsernames();
    console.log(`Đã đồng bộ tên đăng nhập cho ${migration.migratedUsers} tài khoản.`);

    const [attractionCount, accommodationCount, mealCount] = await Promise.all([
        Attraction.countDocuments(),
        Accommodation.countDocuments(),
        MealPlace.countDocuments()
    ]);
    const emptyCollections = [
        ['attractions', attractionCount],
        ['accommodations', accommodationCount],
        ['meal_places', mealCount]
    ].filter(([, count]) => count === 0).map(([name]) => name);
    if (emptyCollections.length) {
        throw new Error(
            `MongoDB thiếu dữ liệu trong collection: ${emptyCollections.join(', ')}. `
            + 'Hãy nạp dữ liệu vào MongoDB trước khi khởi chạy; backend không đọc dữ liệu từ CSV.'
        );
    }
    console.log(
        `Đã xác nhận dữ liệu MongoDB: ${attractionCount} địa điểm, `
        + `${accommodationCount} nơi ở, ${mealCount} quán ăn.`
    );

    app.listen(port, () => {
        console.log(`Server đang chạy tại http://localhost:${port}`);
    });
}

startServer().catch(error => {
    console.error('Không thể khởi động backend:', error);
    process.exitCode = 1;
});
