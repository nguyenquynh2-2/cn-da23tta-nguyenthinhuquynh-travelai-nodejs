let map, markers = [], routeLines = [], currentRouteBounds = null;
const mergedVinhLongBounds = L.latLngBounds([9.45, 105.7], [10.5, 106.8]);

function showMergedVinhLongRegion() {
    if (!map) return;
    map.fitBounds(mergedVinhLongBounds, { padding: [20, 20], maxZoom: 9 });
}

function initMap() {
    map = L.map('map');
    showMergedVinhLongRegion();
    const streetMapLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
            attribution: 'Tiles &copy; Esri, HERE, Garmin, GIS User Community | &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
            maxZoom: 19
        }
    );
    streetMapLayer.addTo(map);
}

function resizeMap() {
    if (!map) return;
    map.invalidateSize();
}

function createRouteMarkerIcon(label, type, offset = [0, 0]) {
    if (type === 'stop') {
        return L.divIcon({
            className: 'route-marker-container',
            html: `<span class="route-marker-badge route-marker-stop">${escapeHtml(label)}</span>`,
            iconSize: [36, 36],
            iconAnchor: [18 - offset[0], 18 - offset[1]],
            popupAnchor: [0, -18]
        });
    }

    const markerClass = type === 'start' ? 'route-marker-start' : 'route-marker-stop';
    return L.divIcon({
        className: 'route-marker-container',
        html: `<span class="route-marker-badge ${markerClass}">${escapeHtml(label)}</span>`,
        iconSize: [36, 36],
        iconAnchor: [18 - offset[0], 18 - offset[1]],
        popupAnchor: offset
    });
}

function addRouteMarker(position, label, type, title, popupContent, offset) {
    const marker = L.marker([position.Lat, position.Lng], {
        icon: createRouteMarkerIcon(label, type, offset)
    }).addTo(map);
    if (type === 'stop') {
        marker.bindTooltip(escapeHtml(title), {
            className: 'map-place-label',
            direction: 'right',
            offset: [10, -12],
            opacity: 1
        });
    }
    marker.bindPopup(popupContent);
    markers.push(marker);
}

function clearMapOverlays() {
    markers.forEach(marker => map.removeLayer(marker));
    routeLines.forEach(line => map.removeLayer(line));
    markers = [];
    routeLines = [];
}

function fitRouteBounds(points) {
    currentRouteBounds = L.latLngBounds(points.map(point => [point.Lat, point.Lng]));
    map.fitBounds(currentRouteBounds, { padding: [30, 30], maxZoom: 13 });
}

function renderMapRoute(days, departure, departureLocation) {
    clearMapOverlays();

    const routePoints = [departure];
    addRouteMarker(
        departure,
        'XP',
        'start',
        'Nơi xuất phát',
        `<b>Nơi xuất phát</b><br>${escapeHtml(departureLocation)}`,
        [0, 0]
    );

    const markerGroups = [];
    let routeOrder = 0;
    days.forEach(day => day.forEach(stop => {
        routeOrder += 1;
        const location = { Lat: Number(stop.Lat), Lng: Number(stop.Lng) };
        let group = markerGroups.find(candidate =>
            candidate.locations.some(existing => getDistanceKm(existing, location) <= 0.05));
        if (!group) {
            group = { locations: [], orders: [] };
            markerGroups.push(group);
        }
        group.locations.push(location);
        group.orders.push(routeOrder);
    }));

    const markerOffsets = new Map();
    markerGroups.forEach(group => {
        if (group.orders.length < 2) return;
        group.orders.forEach((order, index) => {
            const angle = (2 * Math.PI * index / group.orders.length) - Math.PI / 2;
            markerOffsets.set(order, [
                Math.round(Math.cos(angle) * 24),
                Math.round(Math.sin(angle) * 24)
            ]);
        });
    });

    routeOrder = 0;
    days.forEach((day, dayIndex) => {
        day.forEach(stop => {
            routeOrder += 1;
            addRouteMarker(
                { Lat: Number(stop.Lat), Lng: Number(stop.Lng) },
                routeOrder,
                'stop',
                stop.Ten,
                `<b>Thứ tự ${routeOrder} · Ngày ${dayIndex + 1}: ${escapeHtml(stop.Ten)}</b><br>${escapeHtml(stop.DiaChi)}`,
                markerOffsets.get(routeOrder) || [0, 0]
            );
            routePoints.push(stop);
        });
    });

    try {
        const dayRoutes = [];
        let dayStart = departure;
        days.forEach(day => {
            const dayPoints = [[dayStart.Lat, dayStart.Lng]];
            let currentLocation = dayStart;
            day.forEach(stop => {
                const legCoordinates = getRoadRouteCoordinates(currentLocation, stop);
                dayPoints.push(...legCoordinates.slice(1));
                currentLocation = stop;
            });
            if (day.length) {
                dayRoutes.push(dayPoints);
                dayStart = day[day.length - 1];
            }
        });
        dayRoutes.forEach(dayPoints => {
            routeLines.push(L.polyline(dayPoints, { color: '#ffffff', weight: 8, opacity: 0.85 }).addTo(map));
            routeLines.push(L.polyline(dayPoints, { color: '#10b981', weight: 4, opacity: 0.95 }).addTo(map));
        });
    } catch (error) {
        console.error('Không thể dựng tuyến đường Dijkstra từ dữ liệu offline:', error);
        showNotification(error.message || 'Không thể dựng tuyến đường từ dữ liệu OpenStreetMap offline.', 'error');
    }

    if (routePoints.length > 1) {
        fitRouteBounds(routePoints);
        resizeMap();
    } else {
        currentRouteBounds = null;
        resizeMap();
        showMergedVinhLongRegion();
    }
}

function clearMapRoute() {
    clearMapOverlays();
    currentRouteBounds = null;
    resizeMap();
    showMergedVinhLongRegion();
}

function focusRouteMarker(routeStopIndex) {
    const marker = markers[routeStopIndex + 1];
    if (!marker) return;
    markers.slice(1).forEach(routeMarker => routeMarker.closeTooltip());
    map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 14), { duration: 0.6 });
    marker.openTooltip();
}

async function toggleMapFullscreen() {
    const container = document.getElementById('map-viewport');
    if (!document.fullscreenEnabled || !container.requestFullscreen) {
        showNotification('Trình duyệt không hỗ trợ chế độ toàn màn hình.', 'warning');
        return;
    }

    try {
        if (document.fullscreenElement === container) {
            await document.exitFullscreen();
        } else {
            await container.requestFullscreen();
        }
    } catch (error) {
        console.error('Không thể chuyển bản đồ sang chế độ toàn màn hình:', error);
        showNotification('Không thể mở bản đồ toàn màn hình. Hãy thử lại trong trình duyệt.', 'error');
    }
}

document.addEventListener('fullscreenchange', () => {
    const isFullscreen = document.fullscreenElement === document.getElementById('map-viewport');
    const button = document.getElementById('map-fullscreen-button');
    button.setAttribute('aria-pressed', String(isFullscreen));
    button.setAttribute('aria-label', isFullscreen ? 'Thoát toàn màn hình bản đồ' : 'Mở bản đồ toàn màn hình');
    button.title = isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình';
    button.innerHTML = `<i class="fa-solid ${isFullscreen ? 'fa-compress' : 'fa-expand'}" aria-hidden="true"></i>`;
    setTimeout(() => {
        resizeMap();
        resetMapView();
    }, 150);
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape'
        && document.fullscreenElement === document.getElementById('map-viewport')) {
        document.exitFullscreen().catch(error => {
            console.error('Không thể thoát chế độ toàn màn hình bản đồ:', error);
        });
    }
});

function resetMapView() {
    if (!map) return;
    if (!currentRouteBounds) {
        showMergedVinhLongRegion();
        return;
    }
    map.fitBounds(currentRouteBounds, { padding: [30, 30], maxZoom: 13 });
}
