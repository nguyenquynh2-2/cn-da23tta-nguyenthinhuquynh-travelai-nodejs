function switchTab(tabId) {
            document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
            document.getElementById(`tab-${tabId}`).classList.remove('hidden');

            ['trang-chu'].forEach(id => {
                const btn = document.getElementById(`nav-btn-${id}`);
                if(btn) btn.className = "px-4 py-2 text-sm font-medium text-slate-600 hover:text-emerald-600 hover:bg-slate-50 rounded-lg transition";
            });
            const activeBtn = document.getElementById(`nav-btn-${tabId}`);
            if(activeBtn) activeBtn.className = "px-4 py-2 text-sm font-semibold text-emerald-600 bg-emerald-50 rounded-lg transition";

            if(tabId === 'trang-chu') {
                setTimeout(resizeMap, 200);
            }
        }

let pendingDeleteItineraryId = null;
let deleteItineraryTrigger = null;
let isDeletingItinerary = false;
let pendingRenameItineraryId = null;
let renameItineraryTrigger = null;
let isRenamingItinerary = false;
let isViewingSavedItinerary = false;

function getItineraryActionButtonContent() {
    return isViewingSavedItinerary
        ? '<i class="fa-solid fa-wand-magic-sparkles"></i><span>Tạo lịch trình</span>'
        : '<i class="fa-solid fa-wand-magic-sparkles"></i><span>Tạo Lịch Trình Tối Ưu</span>';
}

function setItineraryActionButtonMode(viewingSavedItinerary) {
    isViewingSavedItinerary = viewingSavedItinerary;
    document.querySelectorAll('#itinerary-survey-card input, #itinerary-survey-card select, #itinerary-survey-card button')
        .forEach(control => {
            control.disabled = false;
        });
    const button = document.getElementById('itinerary-action-button');
    button.innerHTML = getItineraryActionButtonContent();
    document.getElementById('new-itinerary-button').classList.toggle('hidden', !viewingSavedItinerary);
}

function handleItineraryAction() {
    generateItinerary();
}

function startNewItinerary(focusDeparture = true) {
    setItineraryActionButtonMode(false);
    const departureInput = document.getElementById('departure-input');
    departureInput.value = '';
    delete departureInput.dataset.gpsLabel;
    delete departureInput.dataset.gpsLat;
    delete departureInput.dataset.gpsLng;
    document.getElementById('gps-status').textContent = 'Nhập địa chỉ hoặc bấm nút GPS';
    document.getElementById('gps-status').className = 'text-[10px] text-slate-400 mt-1 italic';
    document.getElementById('departure-time').value = '';
    document.getElementById('travel-speed').value = '30';
    document.getElementById('travel-start-date').value = '';
    document.getElementById('num-days-select').value = '';
    document.getElementById('custom-day-count').value = '';
    document.getElementById('custom-day-count-container').classList.add('hidden');
    document.querySelectorAll('input[name="so_thich"]').forEach(input => {
        input.checked = false;
    });

    const budget = document.getElementById('budget-range');
    budget.value = budget.min;
    document.getElementById('budget-val').textContent = '';
    document.getElementById('itinerary-feedback').textContent = '';
    document.getElementById('itinerary-feedback').className = 'hidden text-xs font-medium text-center';
    document.getElementById('map-summary-stats').innerHTML =
        '<i class="fa-solid fa-route mr-1.5 text-emerald-600"></i> Chưa có lộ trình';
    document.getElementById('itinerary-list-container').innerHTML = `
        <div class="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 shadow-sm">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                <i class="fa-solid fa-route"></i>
            </span>
            <p class="min-w-0 text-xs leading-5 text-slate-700 md:whitespace-nowrap lg:text-[11px]">
                <strong class="font-extrabold text-emerald-900">Chưa có lịch trình để hiển thị.</strong>
                Nhập nơi xuất phát, chọn giờ khởi hành và số ngày đi, rồi bấm
                <strong class="font-extrabold text-emerald-800">“Tạo Lịch Trình Tối Ưu”</strong>.
            </p>
        </div>`;
    renderMapItineraryDays([]);
    clearMapRoute();
    if (focusDeparture) departureInput.focus();
}

function getGPSLocation() {
            const statusText = document.getElementById('gps-status');
            const inputField = document.getElementById('departure-input');

            if (!navigator.geolocation) {
                statusText.innerText = "Trình duyệt không hỗ trợ GPS!";
                return;
            }

            statusText.innerText = "Đang lấy GPS và nhận diện khu vực...";
            statusText.className = "text-[10px] text-slate-400 mt-1 italic";
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    const lat = position.coords.latitude;
                    const lng = position.coords.longitude;
                    try {
                        const reverseGeocodedAddress = await reverseGeocodeCoordinates(lat, lng);
                        const address = TravelUtils.findKnownGpsAddress(
                            { Lat: lat, Lng: lng },
                            reverseGeocodedAddress
                        ) || reverseGeocodedAddress;
                        inputField.value = address;
                        inputField.dataset.gpsLabel = address;
                        inputField.dataset.gpsLat = String(lat);
                        inputField.dataset.gpsLng = String(lng);
                        statusText.innerText = "Đã lấy địa chỉ hiện tại thành công!";
                        statusText.className = "text-[10px] text-emerald-600 mt-1 font-semibold";
                    } catch (error) {
                        console.error('Không thể đổi tọa độ GPS thành tên địa chỉ:', error);
                        let fallbackName = null;
                        try {
                            await loadTravelData();
                            fallbackName = TravelUtils.findNearbyPlaceName(
                                { Lat: lat, Lng: lng },
                                [...attractionPlaces, ...restPlaces, ...mealPlacesCache]
                            );
                        } catch (dataError) {
                            console.warn('Không thể tra tên địa điểm gần GPS từ dữ liệu nội bộ:', dataError);
                        }
                        if (!fallbackName && isFormerTraVinhLocation({ Lat: lat, Lng: lng })) {
                            fallbackName = 'Trà Vinh, Vĩnh Long';
                        }
                        inputField.value = fallbackName || 'Vị trí GPS hiện tại';
                        inputField.dataset.gpsLabel = inputField.value;
                        inputField.dataset.gpsLat = String(lat);
                        inputField.dataset.gpsLng = String(lng);
                        statusText.innerText = fallbackName
                            ? `Đã xác định vị trí gần ${fallbackName.replace(/^Gần /, '')}.`
                            : "Không tìm được tên địa chỉ; vẫn có thể dùng vị trí GPS này.";
                        statusText.className = "text-[10px] text-amber-600 mt-1 font-semibold";
                    }
                },
                () => {
                    statusText.innerText = "Không thể lấy GPS. Vui lòng nhập tay!";
                    statusText.className = "text-[10px] text-rose-500 mt-1 font-semibold";
                }
            );
        }

const departureInput = document.getElementById('departure-input');

function resizeDepartureInput() {
    departureInput.style.height = 'auto';
    const styles = window.getComputedStyle(departureInput);
    const borderHeight = parseFloat(styles.borderTopWidth) + parseFloat(styles.borderBottomWidth);
    departureInput.style.height = `${departureInput.scrollHeight + borderHeight}px`;
}

departureInput.addEventListener('focus', resizeDepartureInput);
departureInput.addEventListener('blur', () => {
    departureInput.style.height = '';
});
departureInput.addEventListener('input', event => {
    if (document.activeElement === departureInput) resizeDepartureInput();
    delete event.currentTarget.dataset.gpsLabel;
    delete event.currentTarget.dataset.gpsLat;
    delete event.currentTarget.dataset.gpsLng;
});

function getLoggedInUser() {
            try {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        const token = sessionStorage.getItem('travelai-auth-token');
        return user && user.username && token ? { ...user, token } : null;
            } catch (error) {
                localStorage.removeItem('user');
        sessionStorage.removeItem('travelai-auth-token');
                return null;
            }
        }

        function getActiveItineraryStorageKey() {
            const user = getLoggedInUser();
            return user ? `travelai-active-itinerary:${user.username}` : null;
        }

        function setActiveItineraryId(itineraryId) {
            const key = getActiveItineraryStorageKey();
            if (key && itineraryId) sessionStorage.setItem(key, String(itineraryId));
        }

        function getPageScrollStorageKey() {
            const user = getLoggedInUser();
            return `travelai-page-scroll:${user ? user.username : 'guest'}`;
        }

        if ('scrollRestoration' in window.history) {
            window.history.scrollRestoration = 'manual';
        }

        window.addEventListener('pagehide', () => {
            sessionStorage.setItem(getPageScrollStorageKey(), String(window.scrollY));
        });

        function restorePageScrollPosition() {
            const key = getPageScrollStorageKey();
            const savedPosition = sessionStorage.getItem(key);
            if (savedPosition === null) return;

            sessionStorage.removeItem(key);
            const scrollY = Number(savedPosition);
            if (Number.isFinite(scrollY) && scrollY >= 0) {
                requestAnimationFrame(() => window.scrollTo(0, scrollY));
            }
        }

        function getUserInitials(name) {
            return name.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase();
        }

        function updateAvatarDisplay(initialsId, imageId, user, initials) {
            const initialsElement = document.getElementById(initialsId);
            const imageElement = document.getElementById(imageId);

            initialsElement.textContent = initials;
            if (user.avatar) {
                imageElement.src = user.avatar;
                imageElement.classList.remove('hidden');
                initialsElement.classList.add('hidden');
                imageElement.onerror = () => {
                    imageElement.classList.add('hidden');
                    initialsElement.classList.remove('hidden');
                };
            } else {
                imageElement.removeAttribute('src');
                imageElement.classList.add('hidden');
                initialsElement.classList.remove('hidden');
            }
        }

        function updateAuthUI() {
            const user = getLoggedInUser();
            const isLoggedIn = Boolean(user && user.email);
            document.getElementById('auth-header-area').classList.toggle('hidden', isLoggedIn);
            document.getElementById('user-logged-badge').classList.toggle('hidden', !isLoggedIn);
            document.getElementById('user-logged-badge').classList.toggle('flex', isLoggedIn);
            document.getElementById('profile-card').classList.toggle('hidden', !isLoggedIn);

            if (isLoggedIn) {
                const name = user.name || user.email.split('@')[0];
                const initials = getUserInitials(name);
                document.getElementById('user-name-display').textContent = name;
                document.getElementById('sidebar-username').textContent = name;
                document.getElementById('sidebar-email').textContent = user.email;
                updateAvatarDisplay('user-avatar-initials', 'user-avatar-image', user, initials);
                updateAvatarDisplay('sidebar-avatar-initials', 'sidebar-avatar-image', user, initials);
            }
        }

        function logout() {
            localStorage.removeItem('user');
            sessionStorage.removeItem('travelai-auth-token');
            updateAuthUI();
            startNewItinerary(false);
        }

        let personalItinerariesCache = [];

        function getItineraryCostEstimate(itinerary) {
            const dayCount = Number(itinerary.dayCount);
            const nightCount = Number.isInteger(dayCount) ? Math.max(0, dayCount - 1) : 0;
            const lodgingPrices = [];
            if (Array.isArray(itinerary.days)) {
                itinerary.days.slice(0, nightCount).forEach(day => {
                    if (!Array.isArray(day)) return;
                    const restStop = day.find(stop => stop?.isRest);
                    if (!restStop) return;
                    if (restStop.lodgingStaySelected === false) return;
                    const databasePlace = restPlaces.find(place => place.Ten === restStop.Ten) || restStop;
                    const isDoubleRoom = restStop.lodgingRoomType === 'double';
                    const storedPrice = Number(isDoubleRoom
                        ? databasePlace.GiaPhongDoiTrungBinh
                        : databasePlace.GiaPhongTrungBinh);
                    if (Number.isFinite(storedPrice) && storedPrice > 0) {
                        lodgingPrices.push(Math.round(storedPrice));
                        return;
                    }
                    const range = isDoubleRoom
                        ? databasePlace.GiaPhongDoi
                        : databasePlace.GiaPhongDon || databasePlace.GiaPhong;
                    const amounts = (String(range || '').match(/\d[\d.,]*/g) || [])
                        .map(amount => Number(amount.replace(/\D/g, '')))
                        .filter(amount => Number.isFinite(amount) && amount > 0);
                    if (amounts.length) {
                        lodgingPrices.push(Math.round(
                            amounts.reduce((total, amount) => total + amount, 0) / amounts.length
                        ));
                    }
                });
            }
            const averageRoomPrice = lodgingPrices.length
                ? Math.round(lodgingPrices.reduce((total, price) => total + price, 0) / lodgingPrices.length)
                : (Number(itinerary.averageRoomPrice) || 0);
            const attractionCost = Number(itinerary.attractionCost) || 0;
            const mealCost = Number(itinerary.mealCost) || 0;
            const accommodationCost = lodgingPrices.length
                ? lodgingPrices.reduce((total, price) => total + price, 0)
                : (averageRoomPrice * nightCount);
            return {
                nightCount,
                averageRoomPrice,
                attractionCost,
                mealCost,
                accommodationCost,
                totalCost: attractionCost + mealCost + accommodationCost
            };
        }

        async function requestPersonalItineraries(path = '', options = {}) {
            const user = getLoggedInUser();
            if (!user || !user.token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');

            const headers = { Authorization: `Bearer ${user.token}` };
            const request = { method: options.method || 'GET', headers };
            if (options.body !== undefined) {
                headers['Content-Type'] = 'application/json';
                request.body = JSON.stringify(options.body);
            }

            let response;
            try {
                response = await fetch(`http://localhost:5004/api/itineraries${path}`, request);
            } catch (error) {
                throw new Error('Không kết nối được máy chủ để tải lịch sử lịch trình.');
            }

            const contentType = response.headers.get('content-type') || '';
            if (!contentType.toLowerCase().includes('application/json')) {
                throw new Error(`Backend không trả về API JSON (HTTP ${response.status}). Hãy chạy backend của dự án tại cổng 5004.`);
            }

            let result;
            try {
                result = await response.json();
            } catch (error) {
                throw new Error('API lịch sử trả về JSON không hợp lệ.');
            }
            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Không thể xử lý lịch sử lịch trình.');
            }
            return result;
        }

        function setPersonalItinerariesFeedback(message, type = 'info') {
            const feedback = document.getElementById('personal-itineraries-feedback');
            if (!message) {
                feedback.textContent = '';
                feedback.className = 'hidden rounded-xl border px-3 py-2 text-sm font-medium';
                return;
            }
            const styles = {
                info: 'border-blue-200 bg-blue-50 text-blue-800',
                success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                error: 'border-rose-200 bg-rose-50 text-rose-700'
            };
            feedback.textContent = message;
            feedback.className = `rounded-xl border px-3 py-2 text-sm font-medium ${styles[type] || styles.info}`;
            feedback.setAttribute('role', type === 'error' ? 'alert' : 'status');
        }

        function renderPersonalItineraries(itineraries) {
            personalItinerariesCache = itineraries;
            const container = document.getElementById('personal-itineraries-list');
            if (!itineraries.length) {
                container.innerHTML = `
                    <div class="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
                        <i class="fa-regular fa-calendar-xmark text-3xl text-slate-300"></i>
                        <p class="mt-3 text-sm font-semibold text-slate-700">Bạn chưa có lịch trình cá nhân, hãy tạo lịch trình.</p>
                    </div>`;
                return;
            }

            container.innerHTML = itineraries.map(itinerary => {
                const createdAt = new Date(itinerary.createdAt);
                const { totalCost } = getItineraryCostEstimate(itinerary);
                const dateLabel = Number.isNaN(createdAt.getTime())
                    ? 'Ngày tạo không xác định'
                    : createdAt.toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
                const title = itinerary.customName || `Lịch trình ${dateLabel}`;
                return `
                    <article class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div class="min-w-0">
                                <h3 class="font-bold text-slate-900">${escapeHtml(title)}</h3>
                                <p class="mt-1 truncate text-sm text-slate-600"><i class="fa-solid fa-location-dot mr-1 text-rose-500"></i>${escapeHtml(itinerary.departureAddress)}</p>
                                <p class="mt-1 text-xs text-slate-500">${Number(itinerary.dayCount) || 0} ngày · Ngân sách ${Number(itinerary.budget || 0).toLocaleString('vi-VN')} VNĐ · Dự toán ${totalCost.toLocaleString('vi-VN')} VNĐ</p>
                            </div>
                            <div class="flex flex-wrap gap-2 sm:shrink-0">
                                <button type="button" data-itinerary-action="rename" data-itinerary-id="${escapeHtml(itinerary._id)}" aria-label="Đổi tên lịch trình" title="Đổi tên lịch trình" class="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-emerald-700">
                                    <i class="fa-solid fa-pen" aria-hidden="true"></i>
                                </button>
                                <button type="button" data-itinerary-action="view" data-itinerary-id="${escapeHtml(itinerary._id)}" class="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700">
                                    <i class="fa-solid fa-eye mr-1"></i>Xem lịch trình
                                </button>
                                <button type="button" data-itinerary-action="delete" data-itinerary-id="${escapeHtml(itinerary._id)}" class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100">
                                    <i class="fa-solid fa-trash-can mr-1"></i>Xóa
                                </button>
                            </div>
                        </div>
                    </article>`;
            }).join('');
        }

        function setRenameItineraryFeedback(message) {
            const feedback = document.getElementById('rename-itinerary-feedback');
            feedback.textContent = message || '';
            feedback.className = message
                ? 'rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700'
                : 'hidden rounded-xl border px-3 py-2 text-sm font-medium';
        }

        function openRenameItineraryModal(itinerary, trigger) {
            pendingRenameItineraryId = String(itinerary._id);
            renameItineraryTrigger = trigger;
            const modal = document.getElementById('rename-itinerary-modal');
            const nameInput = document.getElementById('rename-itinerary-name');
            nameInput.value = itinerary.customName || '';
            setRenameItineraryFeedback('');
            modal.classList.remove('hidden');
            modal.setAttribute('aria-hidden', 'false');
            nameInput.focus();
            nameInput.select();
        }

        function closeRenameItineraryModal(restoreFocus = true) {
            if (isRenamingItinerary) return;
            const modal = document.getElementById('rename-itinerary-modal');
            modal.classList.add('hidden');
            modal.setAttribute('aria-hidden', 'true');
            pendingRenameItineraryId = null;
            const trigger = renameItineraryTrigger;
            renameItineraryTrigger = null;
            if (!restoreFocus) return;
            if (trigger && trigger.isConnected) trigger.focus();
            else document.getElementById('personal-itineraries-close').focus();
        }

        async function saveRenamedItinerary(event) {
            event.preventDefault();
            if (!pendingRenameItineraryId || isRenamingItinerary) return;
            const nameInput = document.getElementById('rename-itinerary-name');
            const customName = nameInput.value.trim();
            if (!customName) {
                setRenameItineraryFeedback('Vui lòng nhập tên lịch trình.');
                nameInput.focus();
                return;
            }

            const saveButton = document.getElementById('save-rename-itinerary');
            const cancelButton = document.getElementById('cancel-rename-itinerary');
            const closeButton = document.getElementById('close-rename-itinerary');
            const originalButtonContent = saveButton.innerHTML;
            isRenamingItinerary = true;
            saveButton.disabled = true;
            cancelButton.disabled = true;
            closeButton.disabled = true;
            saveButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5" aria-hidden="true"></i>Đang lưu...';

            try {
                const result = await requestPersonalItineraries(
                    `/${encodeURIComponent(pendingRenameItineraryId)}/name`,
                    { method: 'PATCH', body: { customName } }
                );
                if (!result.data || String(result.data._id) !== pendingRenameItineraryId) {
                    throw new Error('Máy chủ không trả về lịch trình đã đổi tên.');
                }
                personalItinerariesCache = personalItinerariesCache.map(itinerary =>
                    String(itinerary._id) === pendingRenameItineraryId
                        ? { ...itinerary, customName: result.data.customName }
                        : itinerary
                );
                renderPersonalItineraries(personalItinerariesCache);
                isRenamingItinerary = false;
                closeRenameItineraryModal(false);
                setPersonalItinerariesFeedback('Đã cập nhật tên lịch trình.', 'success');
                document.getElementById('personal-itineraries-close').focus();
            } catch (error) {
                console.error('Không thể đổi tên lịch trình:', error);
                isRenamingItinerary = false;
                setRenameItineraryFeedback(error.message || 'Không thể đổi tên lịch trình lúc này.');
                nameInput.focus();
            } finally {
                saveButton.disabled = false;
                cancelButton.disabled = false;
                closeButton.disabled = false;
                saveButton.innerHTML = originalButtonContent;
            }
        }

        function openDeleteItineraryConfirmation(itineraryId, trigger) {
            pendingDeleteItineraryId = itineraryId;
            deleteItineraryTrigger = trigger;
            const modal = document.getElementById('delete-itinerary-confirm-modal');
            modal.classList.remove('hidden');
            modal.setAttribute('aria-hidden', 'false');
            document.getElementById('cancel-delete-itinerary').focus();
        }

        function closeDeleteItineraryConfirmation(restoreFocus = true) {
            if (isDeletingItinerary) return;
            const modal = document.getElementById('delete-itinerary-confirm-modal');
            modal.classList.add('hidden');
            modal.setAttribute('aria-hidden', 'true');
            pendingDeleteItineraryId = null;
            const trigger = deleteItineraryTrigger;
            deleteItineraryTrigger = null;
            if (!restoreFocus) return;
            if (trigger && trigger.isConnected) trigger.focus();
            else document.getElementById('personal-itineraries-close').focus();
        }

        async function confirmDeleteItinerary() {
            if (!pendingDeleteItineraryId || isDeletingItinerary) return;
            const confirmButton = document.getElementById('confirm-delete-itinerary');
            const cancelButton = document.getElementById('cancel-delete-itinerary');
            const originalButtonContent = confirmButton.innerHTML;
            isDeletingItinerary = true;
            confirmButton.disabled = true;
            cancelButton.disabled = true;
            confirmButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5" aria-hidden="true"></i>Đang xóa...';

            try {
                const result = await requestPersonalItineraries(
                    `/${encodeURIComponent(pendingDeleteItineraryId)}`,
                    { method: 'DELETE' }
                );
                renderPersonalItineraries(personalItinerariesCache.filter(
                    item => String(item._id) !== String(pendingDeleteItineraryId)
                ));
                isDeletingItinerary = false;
                closeDeleteItineraryConfirmation(false);
                setPersonalItinerariesFeedback(result.message || 'Đã xóa lịch trình khỏi lịch sử.', 'success');
                document.getElementById('personal-itineraries-close').focus();
            } catch (error) {
                console.error('Không thể xóa lịch trình:', error);
                const trigger = deleteItineraryTrigger;
                isDeletingItinerary = false;
                closeDeleteItineraryConfirmation(false);
                setPersonalItinerariesFeedback(error.message, 'error');
                if (trigger && trigger.isConnected) trigger.focus();
                else document.getElementById('personal-itineraries-close').focus();
            } finally {
                confirmButton.disabled = false;
                cancelButton.disabled = false;
                confirmButton.innerHTML = originalButtonContent;
            }
        }

        async function loadPersonalItineraries() {
            const container = document.getElementById('personal-itineraries-list');
            container.innerHTML = '<p class="py-8 text-center text-sm text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang tải lịch sử...</p>';
            setPersonalItinerariesFeedback('');
            try {
                const result = await requestPersonalItineraries();
                renderPersonalItineraries(Array.isArray(result.data) ? result.data : []);
            } catch (error) {
                console.error('Không thể tải lịch sử lịch trình:', error);
                container.innerHTML = '';
                setPersonalItinerariesFeedback(error.message, 'error');
            }
        }

        async function savePersonalItinerary(itinerary) {
            const result = await requestPersonalItineraries('', { method: 'POST', body: itinerary });
            if (!result.data || !result.data._id) {
                throw new Error('Máy chủ không trả về mã lịch trình đã lưu.');
            }
            setActiveItineraryId(result.data._id);
            return result;
        }

        function openPersonalItinerariesModal() {
            const user = getLoggedInUser();
            if (!user) {
                queueNotification('Vui lòng đăng nhập để xem lịch trình cá nhân.', 'warning');
                window.location.href = 'auth.html?mode=login';
                return;
            }

            const modal = document.getElementById('personal-itineraries-modal');
            modal.classList.remove('hidden');
            modal.setAttribute('aria-hidden', 'false');
            document.body.classList.add('overflow-hidden');
            document.getElementById('personal-itineraries-close').focus();
            loadPersonalItineraries();
        }

        function closePersonalItinerariesModal() {
            const modal = document.getElementById('personal-itineraries-modal');
            modal.classList.add('hidden');
            modal.setAttribute('aria-hidden', 'true');
            document.body.classList.remove('overflow-hidden');
        }

        async function showSavedPersonalItinerary(itinerary) {
            const viewer = getLoggedInUser();
            if (!viewer) return;
            await Promise.all([loadTravelData(true), loadRoadNetwork()]);
            const currentViewer = getLoggedInUser();
            if (!currentViewer || currentViewer.username !== viewer.username) return;
            const originalDays = itinerary.days;
            const departure = itinerary.departureLocation;
            if (!Array.isArray(originalDays) || !originalDays.length
                || originalDays.some(day => !Array.isArray(day)) || !departure
                || !Number.isFinite(Number(departure.Lat)) || !Number.isFinite(Number(departure.Lng))) {
                setPersonalItinerariesFeedback('Lịch trình đã lưu thiếu dữ liệu để hiển thị.', 'error');
                return;
            }

            const days = consolidateContinuationStops(originalDays);
            setActiveItineraryId(itinerary._id);
            const departureLocation = { Lat: Number(departure.Lat), Lng: Number(departure.Lng) };
            const savedStops = originalDays.reduce((allStops, day) => allStops.concat(day), []);
            await prepareRoadDistanceMatrix([departureLocation].concat(savedStops));
            const currentViewerAfterLoading = getLoggedInUser();
            if (!currentViewerAfterLoading || currentViewerAfterLoading.username !== viewer.username) return;
            const dayCount = Number(itinerary.dayCount);
            const budget = Number(itinerary.budget);
            const departureTime = itinerary.departureTime;
            const travelStartDate = itinerary.travelStartDate
                || (itinerary.createdAt
                    ? formatLocalDateInputValue(new Date(itinerary.createdAt))
                    : formatLocalDateInputValue(new Date()));
            const estimate = getItineraryCostEstimate(itinerary);
            const stopCount = days.reduce((total, day) => total + day.filter(stop => !stop.isRest).length, 0);
            let routeStart = departureLocation;
            const distance = days.reduce((total, day) => {
                const routePoints = [routeStart].concat(day);
                routeStart = day.length ? day[day.length - 1] : routeStart;
                return total + routePoints.slice(1).reduce((dayDistance, point, index) =>
                    dayDistance + getRoadDistanceKm(routePoints[index], point), 0);
            }, 0);
            document.getElementById('departure-input').value = itinerary.departureAddress;
            delete document.getElementById('departure-input').dataset.gpsLabel;
            delete document.getElementById('departure-input').dataset.gpsLat;
            delete document.getElementById('departure-input').dataset.gpsLng;
            document.getElementById('departure-time').value = departureTime;
            document.getElementById('travel-start-date').value = travelStartDate;
            document.getElementById('travel-speed').value = String(itinerary.travelSpeedKph || 30);
            setSelectedDayCount(dayCount);
            document.getElementById('budget-range').value = String(budget);
            document.getElementById('budget-val').textContent = `${budget.toLocaleString('vi-VN')} VNĐ`;
            const interests = Array.isArray(itinerary.interests) ? itinerary.interests : [];
            document.querySelectorAll('input[name="so_thich"]').forEach(input => {
                input.checked = interests.includes(input.value);
            });
            setItineraryActionButtonMode(true);

            renderMapRoute(days, departureLocation, itinerary.departureAddress);
            renderMapItineraryDays(days);
            document.getElementById('map-summary-stats').innerHTML =
                `<i class="fa-solid fa-route mr-1.5 text-emerald-600"></i> ${stopCount} điểm + ${dayCount} nơi nghỉ | ~${distance.toFixed(1)} km`;
            renderItineraryList(
                days, budget, estimate.attractionCost, estimate.mealCost,
                estimate.accommodationCost, estimate.averageRoomPrice,
                estimate.nightCount, estimate.totalCost, distance,
                departureTime, departureLocation
            );

            closePersonalItinerariesModal();
            switchTab('trang-chu');
            const itineraryFeedback = document.getElementById('itinerary-feedback');
            itineraryFeedback.textContent = '';
            itineraryFeedback.className = 'hidden text-xs font-medium text-center';
            setTimeout(resizeMap, 200);
        }

        async function restoreLatestPersonalItinerary() {
            const viewer = getLoggedInUser();
            if (!viewer) {
                restorePageScrollPosition();
                return;
            }

            try {
                const result = await requestPersonalItineraries();
                if (!Array.isArray(result.data)) {
                    throw new Error('Máy chủ trả về danh sách lịch trình không hợp lệ.');
                }
                const currentViewer = getLoggedInUser();
                if (!currentViewer || currentViewer.username !== viewer.username) return;
                if (!result.data.length) return;

                personalItinerariesCache = result.data;
                const activeKey = getActiveItineraryStorageKey();
                const activeId = activeKey ? sessionStorage.getItem(activeKey) : null;
                const activeItinerary = result.data.find(itinerary => String(itinerary._id) === activeId)
                    || result.data[0];
                await showSavedPersonalItinerary(activeItinerary);
            } catch (error) {
                console.error('Không thể khôi phục lịch trình gần nhất:', error);
                showNotification(error.message || 'Không thể khôi phục lịch trình gần nhất.', 'error');
            } finally {
                restorePageScrollPosition();
            }
        }

        document.getElementById('personal-itineraries-list').addEventListener('click', async event => {
            const button = event.target.closest('button[data-itinerary-action]');
            if (!button) return;
            const itinerary = personalItinerariesCache.find(item => String(item._id) === button.dataset.itineraryId);
            if (!itinerary) return;

            if (button.dataset.itineraryAction === 'view') {
                try {
                    await showSavedPersonalItinerary(itinerary);
                } catch (error) {
                    console.error('Không thể mở lịch trình đã lưu:', error);
                    setPersonalItinerariesFeedback(error.message || 'Không thể mở lịch trình đã lưu.', 'error');
                }
                return;
            }
            if (button.dataset.itineraryAction === 'rename') {
                openRenameItineraryModal(itinerary, button);
                return;
            }
            if (button.dataset.itineraryAction === 'delete') {
                openDeleteItineraryConfirmation(itinerary._id, button);
            }
        });

        document.getElementById('itinerary-survey-card').addEventListener('submit', event => {
            event.preventDefault();
            handleItineraryAction();
        });

        document.getElementById('rename-itinerary-form').addEventListener('submit', saveRenamedItinerary);
        document.getElementById('cancel-rename-itinerary').addEventListener('click', () => {
            closeRenameItineraryModal();
        });
        document.getElementById('close-rename-itinerary').addEventListener('click', () => {
            closeRenameItineraryModal();
        });
        document.getElementById('rename-itinerary-modal').addEventListener('click', event => {
            if (event.target.id === 'rename-itinerary-modal') closeRenameItineraryModal();
        });

        document.getElementById('confirm-delete-itinerary').addEventListener('click', confirmDeleteItinerary);
        document.getElementById('cancel-delete-itinerary').addEventListener('click', () => {
            closeDeleteItineraryConfirmation();
        });
        document.getElementById('delete-itinerary-confirm-modal').addEventListener('click', event => {
            if (event.target.id === 'delete-itinerary-confirm-modal') closeDeleteItineraryConfirmation();
        });

        document.getElementById('personal-itineraries-modal').addEventListener('click', event => {
            if (event.target.id === 'personal-itineraries-modal') closePersonalItinerariesModal();
        });
        document.addEventListener('keydown', event => {
            const renameModal = document.getElementById('rename-itinerary-modal');
            if (event.key === 'Escape' && !renameModal.classList.contains('hidden')) {
                closeRenameItineraryModal();
                return;
            }
            const deleteModal = document.getElementById('delete-itinerary-confirm-modal');
            if (event.key === 'Escape' && !deleteModal.classList.contains('hidden')) {
                closeDeleteItineraryConfirmation();
                return;
            }
            const modal = document.getElementById('personal-itineraries-modal');
            if (event.key === 'Escape' && !modal.classList.contains('hidden')) closePersonalItinerariesModal();
        });

        window.onload = async function() {
            initMap();
            updateAuthUI();
            try {
                await loadRoadNetwork();
            } catch (error) {
                console.error('Không thể tải dữ liệu mạng đường offline:', error);
                showNotification(error.message || 'Không thể tải dữ liệu mạng đường offline.', 'error');
                return;
            }
            await restoreLatestPersonalItinerary();
        };
