const fs = require('fs/promises');
const path = require('path');
const Accommodation = require('../models/Accommodation');
const Attraction = require('../models/Attraction');
const MealPlace = require('../models/MealPlace');
const {
    parseCsvRecords,
    parseCoordinate,
    parseMoney,
    parsePriceAverage,
    parseRating
} = require('../utils/csvParser');

const projectRoot = path.resolve(__dirname, '../../');

function splitCategories(value) {
    return String(value).split(/[\/|]/).map(category => category.trim()).filter(Boolean);
}

function parseTime(value, index = 0) {
    return String(value).split('/')[index]?.trim() || '';
}

function validateLocation(record, label) {
    if (!record.Ten || !record.DiaChi
        || !Number.isFinite(record.Lat) || !Number.isFinite(record.Lng)
        || record.Lat < -90 || record.Lat > 90
        || record.Lng < -180 || record.Lng > 180) {
        throw new Error(`Dữ liệu tọa độ hoặc địa chỉ không hợp lệ trong ${label}: ${record.Ten || 'dòng không tên'}.`);
    }
}

async function readRecords(fileName) {
    const content = await fs.readFile(path.join(projectRoot, fileName), 'utf8');
    return parseCsvRecords(content);
}

async function upsertMissing(Model, records, synchronizeFields = []) {
    const operations = records.map(record => {
        const insertRecord = { ...record };
        synchronizeFields.forEach(field => { delete insertRecord[field]; });
        return {
            updateOne: {
                filter: { Ten: record.Ten },
                update: {
                    $setOnInsert: insertRecord,
                    ...(synchronizeFields.length
                        ? { $set: Object.fromEntries(synchronizeFields.map(field => [field, record[field]])) }
                        : {})
                },
                upsert: true
            }
        };
    });
    if (operations.length) await Model.bulkWrite(operations, { ordered: true });
}

async function repairMisparsedLatitudes(Model, records) {
    const operations = records
        .filter(record => record.Lat >= 9 && record.Lat <= 11)
        .map(record => ({
            updateOne: {
                filter: { Ten: record.Ten, Lat: { $gt: 0, $lt: 2 } },
                update: { $set: { Lat: record.Lat, Lng: record.Lng } }
            }
        }));
    if (operations.length) await Model.bulkWrite(operations, { ordered: true });
}

async function seedTravelData() {
    const [attractionRows, accommodationRows, mealRows] = await Promise.all([
        readRecords('dia_diem_du_lich_downloaded.csv'),
        readRecords('danh_sach_luu_tru_downloaded.csv'),
        readRecords('quan_an_downloaded.csv')
    ]);

    const attractions = attractionRows.map(row => {
        const categories = splitCategories(row.Loai_Hinh_Du_Lich);
        const record = {
            Ten: row.Ten_Dia_Diem,
            Loai: categories,
            LoaiChinh: categories[0] || 'Du lịch',
            DiaChi: row.Dia_Chi,
            ThoiGian: parseMoney(row.Thoi_Gian_Tham_Quan_Trung_Binh_Phut),
            ChiPhi: parseMoney(row.Gia_Ve),
            MoTa: row.Mo_Ta_Dia_Diem,
            Lat: parseCoordinate(row.Latitude, 1),
            Lng: parseCoordinate(row.Longitude, 3),
            GioMoCua: row.Gio_Mo_Cua,
            GioDongCua: row.Gio_Dong_Cua,
            DiemDanhGia: parseRating(row.Diem_Danh_Gia_Trung_Binh)
        };
        validateLocation(record, 'dia_diem_du_lich_downloaded.csv');
        if (!Number.isFinite(record.ThoiGian) || !Number.isFinite(record.ChiPhi)) {
            throw new Error(`Thời gian hoặc giá vé không hợp lệ: ${record.Ten}.`);
        }
        return record;
    });

    const accommodations = accommodationRows.map(row => {
        const singleRoomPrice = row.Gia_Phong_Trung_Binh_1_Dem_phong_don
            || row.Gia_Phong_Trung_Binh_1_Dem
            || '';
        const doubleRoomPrice = row.Gia_Phong_Trung_Binh_1_Dem_phong_doi || '';
        const record = {
            Ten: row.Ten_Khach_San_Homestay,
            LoaiHinh: row.Loai_Hinh_Luu_Tru,
            HangSao: row.Hang_Sao_Phan_Khuc,
            DiaChi: row.Dia_Chi,
            Lat: parseCoordinate(row.Latitude, 1),
            Lng: parseCoordinate(row.Longitude, 3),
            GiaPhong: singleRoomPrice,
            GiaPhongDon: singleRoomPrice,
            GiaPhongDoi: doubleRoomPrice,
            GiaPhongTrungBinh: parsePriceAverage(singleRoomPrice),
            GiaPhongDoiTrungBinh: parsePriceAverage(doubleRoomPrice),
            GioNhanPhong: parseTime(row.Gio_Nhan_Tra_Phong),
            GioTraPhong: parseTime(row.Gio_Nhan_Tra_Phong, 1),
            TienIch: row.Tien_Ich_Noi_Bat,
            DiemDanhGia: parseRating(row.Diem_Danh_Gia)
        };
        validateLocation(record, 'danh_sach_luu_tru_downloaded.csv');
        if (!Number.isFinite(record.GiaPhongTrungBinh)) {
            throw new Error(`Giá phòng không hợp lệ: ${record.Ten}.`);
        }
        if (!Number.isFinite(record.GiaPhongDoiTrungBinh)) {
            throw new Error(`Giá phòng đôi không hợp lệ: ${record.Ten}.`);
        }
        return record;
    });

    const meals = mealRows.map(row => {
        const record = {
            Ten: row.Ten_Quan_An_Nha_Hang,
            Loai: splitCategories(row.Loai_Hinh_Am_Thuc),
            DiaChi: row.Dia_Chi,
            Lat: parseCoordinate(row.Latitude, 1),
            Lng: parseCoordinate(row.Longitude, 3),
            ChiPhi: parseMoney(row.Gia_Trung_BinhVND),
            ThoiGian: 45,
            GioMoCua: row.Gio_Mo_Cua,
            GioDongCua: row.Gio_Dong_Cua,
            MoTa: row.Mon_An_Tieu_Bieu_Dac_San,
            DiemDanhGia: parseRating(row.Diem_Danh_Gia_Rating),
            DiaDiemGanNhat: row.Dia_Diem_Tham_Quan_Gan_Nhat
        };
        validateLocation(record, 'quan_an_downloaded.csv');
        if (!Number.isFinite(record.ChiPhi)) throw new Error(`Giá ăn không hợp lệ: ${record.Ten}.`);
        return record;
    });

    await Promise.all([
        upsertMissing(Attraction, attractions, ['Loai', 'LoaiChinh']),
        upsertMissing(Accommodation, accommodations, [
            'LoaiHinh',
            'HangSao',
            'DiaChi',
            'Lat',
            'Lng',
            'GiaPhong',
            'GiaPhongDon',
            'GiaPhongDoi',
            'GiaPhongTrungBinh',
            'GiaPhongDoiTrungBinh',
            'GioNhanPhong',
            'GioTraPhong',
            'TienIch',
            'DiemDanhGia'
        ]),
        upsertMissing(MealPlace, meals)
    ]);
    await Promise.all([
        repairMisparsedLatitudes(Attraction, attractions),
        repairMisparsedLatitudes(Accommodation, accommodations),
        repairMisparsedLatitudes(MealPlace, meals)
    ]);

    return {
        attractions: attractions.length,
        accommodations: accommodations.length,
        meals: meals.length
    };
}

module.exports = { seedTravelData };
