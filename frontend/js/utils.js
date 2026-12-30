const defaultDeparture = { Lat: 9.9348, Lng: 106.3451 };

function escapeHtml(value) {
            return String(value).replace(/[&<>"']/g, character => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[character]);
        }

function getDistanceKm(from, to) {
            const radians = degrees => degrees * Math.PI / 180;
            const latDistance = radians(to.Lat - from.Lat);
            const lngDistance = radians(to.Lng - from.Lng);
            const a = Math.sin(latDistance / 2) ** 2
                + Math.cos(radians(from.Lat)) * Math.cos(radians(to.Lat)) * Math.sin(lngDistance / 2) ** 2;
            return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        }

        const departureLookupCache = new Map();

        function normalizeDepartureText(value) {
            return String(value || '').normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/đ/g, 'd')
                .toLocaleLowerCase('vi');
        }

        function isFormerTraVinhLocation(location) {
            const placeText = normalizeDepartureText(location.displayName);
            if (/\b(ben tre|ba tri)\b/.test(placeText)) return false;
            if (/\b(tra vinh|duyen hai|cau ngang|cang long|cau ke|chau thanh|tieu can|tra cu)\b/.test(placeText)) {
                return true;
            }

            const latitude = Number(location.Lat);
            const longitude = Number(location.Lng);
            return Number.isFinite(latitude) && Number.isFinite(longitude)
                && latitude >= 9.3 && latitude <= 10.35
                && longitude >= 105.5 && longitude <= 106.75;
        }

        function isFormerTraVinhPhotonResult(feature) {
            const properties = feature?.properties || {};
            const administrativeText = normalizeDepartureText([
                properties.suburb,
                properties.district,
                properties.county,
                properties.city,
                properties.town,
                properties.village,
                properties.state
            ].filter(Boolean).join(' '));
            if (/\b(ben tre|ba tri)\b/.test(administrativeText)) return false;
            if (/\b(tra vinh|duyen hai|cau ngang|cang long|cau ke|chau thanh|tieu can|tra cu)\b/.test(administrativeText)) {
                return true;
            }

            const [longitude, latitude] = feature.geometry?.coordinates || [];
            return Number.isFinite(latitude) && Number.isFinite(longitude)
                && latitude >= 9.3 && latitude <= 10.35
                && longitude >= 105.5 && longitude <= 106.75;
        }

        async function lookupDepartureWithPhoton(input) {
            const cacheKey = input.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
            if (departureLookupCache.has(cacheKey)) return departureLookupCache.get(cacheKey);

            const normalizedInput = normalizeDepartureText(input);
            const localQueries = [];
            if (!normalizedInput.includes('tra vinh') && !normalizedInput.includes('vinh long')) {
                localQueries.push(`${input.trim()}, Trà Vinh, Việt Nam`);
            }
            localQueries.push(`${input.trim()}, Việt Nam`);
            if (!normalizedInput.includes('vinh long')) {
                localQueries.push(`${input.trim()}, Vĩnh Long, Việt Nam`);
            }
            const queryPhoton = async (query, useLocalBias = false) => {
                const url = new URL('https://photon.komoot.io/api/');
                url.searchParams.set('limit', '5');
                url.searchParams.set('q', query);
                if (useLocalBias) {
                    url.searchParams.set('lat', String(defaultDeparture.Lat));
                    url.searchParams.set('lon', String(defaultDeparture.Lng));
                }
                const response = await fetch(url, {
                    headers: { 'Accept-Language': 'vi' },
                    signal: AbortSignal.timeout(10000)
                });
                if (!response.ok) throw new Error('Photon không phản hồi thành công.');
                const result = await response.json();
                return Array.isArray(result?.features) ? result.features : [];
            };

            let feature = null;
            let estimated = false;
            for (let index = 0; index < localQueries.length; index += 1) {
                if (index) await new Promise(resolve => setTimeout(resolve, 1000));
                const localFeatures = await queryPhoton(localQueries[index], true);
                feature = localFeatures.find(isFormerTraVinhPhotonResult) || null;
                if (feature) {
                    estimated = index > 0;
                    break;
                }
            }
            if (!feature) {
                const error = new Error('Không tìm thấy địa chỉ xuất phát.');
                error.code = 'ADDRESS_NOT_FOUND';
                throw error;
            }

            const [Lng, Lat] = feature.geometry?.coordinates || [];
            const location = {
                Lat: Number(Lat),
                Lng: Number(Lng),
                displayName: feature.properties?.name || input.trim(),
                estimated
            };
            if (!Number.isFinite(location.Lat) || !Number.isFinite(location.Lng)
                || location.Lat < -90 || location.Lat > 90
                || location.Lng < -180 || location.Lng > 180) {
                throw new Error('Dịch vụ định vị trả về tọa độ không hợp lệ.');
            }

            departureLookupCache.set(cacheKey, location);
            return location;
        }

        async function reverseGeocodeCoordinates(latitude, longitude) {
            let backendError;
            try {
                const response = await fetch(
                    `http://localhost:5004/api/reverse-geocode?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`,
                    { signal: AbortSignal.timeout(10000) }
                );
                const result = await response.json();
                if (response.ok && result.success && result.data?.displayName) {
                    return result.data.displayName;
                }
                backendError = new Error(result.message || 'Backend không tìm thấy khu vực GPS.');
            } catch (error) {
                backendError = error;
            }

            const url = new URL('https://photon.komoot.io/reverse');
            url.searchParams.set('lat', String(latitude));
            url.searchParams.set('lon', String(longitude));
            url.searchParams.set('lang', 'vi');
            const response = await fetch(url, {
                headers: { 'Accept-Language': 'vi' },
                signal: AbortSignal.timeout(10000)
            });
            if (!response.ok) {
                console.error('Không tìm được khu vực GPS từ backend hoặc Photon:', backendError);
                throw new Error(`Photon trả về HTTP ${response.status}.`);
            }

            const feature = (await response.json())?.features?.[0];
            if (!feature) {
                console.error('Không tìm được khu vực GPS từ backend hoặc Photon:', backendError);
                throw new Error('Không tìm thấy tên địa điểm gần vị trí GPS này.');
            }

            const properties = feature.properties || {};
            const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
            const displayName = [
                properties.name,
                street,
                properties.suburb,
                properties.district || properties.county,
                properties.city || properties.town || properties.village,
                properties.state,
                properties.country
            ].filter(Boolean).filter((part, index, parts) => parts.indexOf(part) === index).join(', ');
            if (!displayName) throw new Error('Photon không trả về tên khu vực cho vị trí GPS này.');

            return displayName;
        }

        async function resolveDeparture(input) {
            const departureInput = document.getElementById('departure-input');
            if (departureInput
                && departureInput.dataset.gpsLabel === input.trim()
                && departureInput.value.trim() === input.trim()) {
                const Lat = Number(departureInput.dataset.gpsLat);
                const Lng = Number(departureInput.dataset.gpsLng);
                if (Number.isFinite(Lat) && Number.isFinite(Lng)) {
                    return { location: { Lat, Lng }, estimated: false, displayName: input.trim() };
                }
            }

            const coordinates = input.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
            if (coordinates) {
                const Lat = Number(coordinates[1]);
                const Lng = Number(coordinates[2]);
                if (Lat >= -90 && Lat <= 90 && Lng >= -180 && Lng <= 180) {
                    return { location: { Lat, Lng }, estimated: false };
                }
                throw new Error('Tọa độ xuất phát không hợp lệ. Hãy nhập theo dạng vĩ độ, kinh độ.');
            }

            const isDefault = input.trim().toLocaleLowerCase('vi') === 'đại học trà vinh';
            if (isDefault) return { location: defaultDeparture, estimated: false };

            let backendError;
            try {
                const response = await fetch(`http://localhost:5004/api/geocode?query=${encodeURIComponent(input)}`);
                const result = await response.json();
                if (response.ok && result.success && result.data) {
                    const location = {
                        Lat: Number(result.data.Lat),
                        Lng: Number(result.data.Lng),
                        displayName: result.data.displayName
                    };
                    if (isFormerTraVinhLocation(location)) {
                        return {
                            location,
                            estimated: Boolean(result.data.estimated),
                            displayName: result.data.displayName
                        };
                    }
                    backendError = new Error('Backend trả về địa chỉ ngoài khu vực Trà Vinh.');
                } else {
                    backendError = new Error(result.message || 'Backend không tìm thấy địa chỉ.');
                }
            } catch (error) {
                backendError = error;
            }

            try {
                const location = await lookupDepartureWithPhoton(input);
                return {
                    location,
                    estimated: location.estimated,
                    displayName: location.displayName
                };
            } catch (directError) {
                if (directError.code === 'ADDRESS_NOT_FOUND') throw directError;
                console.error('Không thể tra cứu địa chỉ qua backend hoặc trình duyệt:', backendError, directError);
                throw new Error('Không kết nối được Photon từ backend hoặc trình duyệt. Hãy kiểm tra Internet/tường lửa hoặc thử lại sau.');
            }
        }

        function parseClockTime(time) {
            return TravelUtils.parseClockTime(time);
        }

        function formatClockTime(totalMinutes) {
            return TravelUtils.formatClockTime(totalMinutes);
        }

        function getSelectedTravelSpeedKph() {
            const speedInput = document.getElementById('travel-speed');
            return speedInput ? Number(speedInput.value) : 30;
        }

        function estimateTravelMinutes(from, to, speedKph = getSelectedTravelSpeedKph()) {
            const distance = getRoadDistanceKm(from, to);
            return TravelUtils.estimateTravelMinutes(distance, speedKph);
        }
