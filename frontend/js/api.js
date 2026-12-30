let attractionPlaces = [];
let restPlaces = [];
let mealPlacesCache = [];
let travelDataLoaded = false;
let lodgingSummary = null;

async function loadTravelData(forceRefresh = false) {
    if (travelDataLoaded && !forceRefresh) return;

    let response;
    try {
        response = await fetch('http://localhost:5004/api/travel-data', { cache: 'no-store' });
    } catch (error) {
        throw new Error('Không kết nối được API dữ liệu MongoDB ở cổng 5004.');
    }

    let result;
    try {
        result = await response.json();
    } catch (error) {
        throw new Error(`Backend dữ liệu trả về phản hồi không hợp lệ (HTTP ${response.status}).`);
    }

    const data = result.data;
    if (!response.ok || !result.success
        || !Array.isArray(data?.attractions) || !data.attractions.length
        || !Array.isArray(data?.accommodations) || !data.accommodations.length
        || !Array.isArray(data?.meals) || !data.meals.length) {
        throw new Error(result.message || 'MongoDB chưa có đủ dữ liệu điểm đến, nơi ở và quán ăn.');
    }

    attractionPlaces = data.attractions;
    restPlaces = data.accommodations;
    mealPlacesCache = data.meals;
    lodgingSummary = data.lodgingSummary || null;
    travelDataLoaded = true;
}
