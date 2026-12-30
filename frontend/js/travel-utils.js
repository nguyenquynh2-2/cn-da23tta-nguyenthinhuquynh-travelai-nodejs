(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.TravelUtils = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    function parseClockTime(value) {
        const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || '').trim());
        return match ? Number(match[1]) * 60 + Number(match[2]) : null;
    }

    function formatClockTime(totalMinutes) {
        const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
        return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
    }

    function parseOpeningHours(openValue, closeValue) {
        const normalize = value => String(value || '').trim().toLowerCase();
        const openingText = normalize(openValue);
        const closingText = normalize(closeValue);
        const allDay = value => /^(?:24\s*\/\s*7|cả\s*ngày|ca\s*ngay|mở\s*cả\s*ngày|mo\s*ca\s*ngay)$/i.test(value);
        if (allDay(openingText) || allDay(closingText)) return null;
        if (!openingText || !closingText) return null;

        const opening = parseClockTime(openingText);
        const closing = /^24:00(?::00)?$/.test(closingText)
            ? 1440
            : parseClockTime(closingText);
        if (opening === null || closing === null) {
            throw new RangeError('Giờ mở cửa và giờ đóng cửa phải theo định dạng HH:mm.');
        }
        if (opening === 0 && closing >= 1439) return null;
        return { opening, closing: closing <= opening ? closing + 1440 : closing };
    }

    function simulateVisit(stop, arrivalMinutes, durationMinutes) {
        const window = parseOpeningHours(stop && stop.GioMoCua, stop && stop.GioDongCua);
        const start = window ? Math.max(arrivalMinutes, window.opening) : arrivalMinutes;
        const finish = start + Math.max(0, Number(durationMinutes) || 0);
        const violatesHours = Boolean(window && (start > window.closing || finish > window.closing));
        return {
            arrivalMinutes: start,
            finishMinutes: finish,
            waitMinutes: start - arrivalMinutes,
            violatesHours
        };
    }

    function estimateTravelMinutes(distanceKm, speedKph = 30) {
        const distance = Number(distanceKm);
        const speed = Number(speedKph);
        if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(speed) || speed <= 0) {
            throw new RangeError('Quãng đường và tốc độ phải là số hợp lệ.');
        }
        return distance === 0 ? 0 : Math.max(5, Math.ceil(distance * 60 / speed / 5) * 5);
    }

    function findNearbyPlaceName(location, places, maxDistanceKm = 5) {
        const latitude = Number(location && location.Lat);
        const longitude = Number(location && location.Lng);
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
            || !Number.isFinite(longitude) || longitude < -180 || longitude > 180
            || !Number.isFinite(maxDistanceKm) || maxDistanceKm < 0) {
            throw new RangeError('Tọa độ GPS hoặc bán kính tìm địa điểm không hợp lệ.');
        }

        const radians = degrees => degrees * Math.PI / 180;
        const nearest = (Array.isArray(places) ? places : [])
            .filter(place => place && place.Ten
                && Number.isFinite(Number(place.Lat)) && Number.isFinite(Number(place.Lng)))
            .map(place => {
                const latDistance = radians(Number(place.Lat) - latitude);
                const lngDistance = radians(Number(place.Lng) - longitude);
                const a = Math.sin(latDistance / 2) ** 2
                    + Math.cos(radians(latitude)) * Math.cos(radians(Number(place.Lat)))
                    * Math.sin(lngDistance / 2) ** 2;
                return {
                    place,
                    distance: 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
                };
            })
            .sort((first, second) => first.distance - second.distance)[0];
        return nearest && nearest.distance <= maxDistanceKm
            ? `Gần ${nearest.place.Ten}`
            : null;
    }

    function findKnownGpsAddress(location, geocodedAddress = '') {
        const latitude = Number(location && location.Lat);
        const longitude = Number(location && location.Lng);
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
            || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
            throw new RangeError('Tọa độ GPS không hợp lệ.');
        }

        const normalizedAddress = String(geocodedAddress).normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase('vi')
            .replace(/đ/g, 'd');
        const isTraVinhUniversity = normalizedAddress.includes('dai hoc tra vinh');
        const isTraVinhUniversityCampus = latitude >= 9.9184 && latitude <= 9.9251
            && longitude >= 106.3452 && longitude <= 106.3511;
        return isTraVinhUniversity || isTraVinhUniversityCampus
            ? 'Đại học Trà Vinh, Số 126 Nguyễn Thiện Thành, Khóm 4, Phường Hòa Thuận, Tỉnh Vĩnh Long, Việt Nam'
            : null;
    }

    return {
        parseClockTime,
        formatClockTime,
        parseOpeningHours,
        simulateVisit,
        estimateTravelMinutes,
        findNearbyPlaceName,
        findKnownGpsAddress
    };
}));
