let selectedAvatarFile = null;
let avatarPreviewUrl = null;
let previousModalFocus = null;
const PASSWORD_RESET_STATUS_TTL_MS = 5 * 60 * 1000;

function getPasswordResetStatusKey(userId) {
    return `travelai-password-reset-complete:${userId}`;
}

function showPasswordResetCompleteFeedback() {
    showInlineAccountFeedback(
        'account-password-reset-feedback',
        'Mật khẩu đã được đặt lại. Hãy đăng nhập lại bằng mật khẩu mới.',
        'success'
    );
}

function restorePasswordResetFeedback(user) {
    if (!user.id) return;
    const statusKey = getPasswordResetStatusKey(user.id);
    const completedAt = Number(localStorage.getItem(statusKey));
    if (!completedAt) return;
    if (Date.now() - completedAt > PASSWORD_RESET_STATUS_TTL_MS) {
        localStorage.removeItem(statusKey);
        return;
    }
    showPasswordResetCompleteFeedback();
}

function showInlineAccountFeedback(elementId, message, type = 'info') {
    const feedback = document.getElementById(elementId);
    const styles = {
        success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        error: 'border-rose-200 bg-rose-50 text-rose-700',
        info: 'border-blue-200 bg-blue-50 text-blue-800'
    };
    feedback.textContent = message;
    feedback.className = `rounded-xl border px-3 py-2 text-sm font-medium ${styles[type] || styles.info}`;
    feedback.setAttribute('role', type === 'error' ? 'alert' : 'status');
    feedback.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
}

function showAccountFeedback(message, type = 'info') {
    showInlineAccountFeedback('account-password-feedback', message, type);
}

function showAvatarFeedback(message, type = 'info') {
    showInlineAccountFeedback('account-avatar-feedback', message, type);
}

function clearAccountFeedback() {
    clearPasswordFeedback();
    clearAvatarFeedback();
    const resetFeedback = document.getElementById('account-password-reset-feedback');
    resetFeedback.textContent = '';
    resetFeedback.className = 'hidden mt-1 text-xs font-medium';
}

function clearPasswordFeedback() {
    const feedback = document.getElementById('account-password-feedback');
    feedback.textContent = '';
    feedback.className = 'hidden rounded-xl border px-3 py-2 text-sm font-medium';
}

function clearAvatarFeedback() {
    const feedback = document.getElementById('account-avatar-feedback');
    feedback.textContent = '';
    feedback.className = 'hidden rounded-xl border px-3 py-2 text-sm font-medium';
}

function togglePasswordVisibility(button) {
    const input = document.getElementById(button.dataset.passwordToggle);
    const showPassword = input.type === 'password';
    input.type = showPassword ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(showPassword));
    button.setAttribute('aria-label', showPassword ? button.dataset.hideLabel : button.dataset.showLabel);
    button.innerHTML = `<i class="fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}" aria-hidden="true"></i>`;
}

function resetPasswordVisibility() {
    document.querySelectorAll('[data-password-toggle]').forEach(button => {
        const input = document.getElementById(button.dataset.passwordToggle);
        input.type = 'password';
        button.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-label', button.dataset.showLabel);
        button.innerHTML = '<i class="fa-solid fa-eye" aria-hidden="true"></i>';
    });
}

function updateAccountModalAvatar(user) {
    const initialsElement = document.getElementById('account-avatar-initials');
    const imageElement = document.getElementById('account-avatar-image');
    const name = user.name || user.username;

    initialsElement.textContent = getUserInitials(name);
    if (user.avatar) {
        imageElement.src = user.avatar;
        imageElement.classList.remove('hidden');
        initialsElement.classList.add('hidden');
    } else {
        imageElement.removeAttribute('src');
        imageElement.classList.add('hidden');
        initialsElement.classList.remove('hidden');
    }
}

function openAccountModal() {
    const user = getLoggedInUser();
    if (!user || !user.email) {
        showNotification('Vui lòng đăng nhập để quản lý tài khoản.', 'warning');
        return;
    }

    previousModalFocus = document.activeElement;
    clearAccountFeedback();
    document.getElementById('account-name-display').textContent = user.name || user.username;
    document.getElementById('account-username-display').textContent = user.username;
    document.getElementById('account-email-display').textContent = user.email;
    updateAccountModalAvatar(user);
    restorePasswordResetFeedback(user);
    const modal = document.getElementById('account-modal');
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('overflow-hidden');
    document.getElementById('account-modal-close').focus();
}

function clearAccountForms() {
    document.getElementById('account-avatar-form').reset();
    document.getElementById('account-password-form').reset();
    resetPasswordVisibility();
    selectedAvatarFile = null;
    if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
        avatarPreviewUrl = null;
    }
    clearAccountFeedback();
}

function closeAccountModal() {
    const modal = document.getElementById('account-modal');
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('overflow-hidden');
    clearAccountForms();
    if (previousModalFocus && previousModalFocus.isConnected) previousModalFocus.focus();
}

function handleAvatarFileSelection(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        showAvatarFeedback('Ảnh đại diện: chỉ hỗ trợ định dạng JPG, PNG hoặc WebP.', 'error');
        event.target.value = '';
        selectedAvatarFile = null;
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        showAvatarFeedback('Ảnh đại diện: dung lượng ảnh không được vượt quá 5 MB.', 'error');
        event.target.value = '';
        selectedAvatarFile = null;
        return;
    }

    selectedAvatarFile = file;
    clearAvatarFeedback();
    if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    avatarPreviewUrl = URL.createObjectURL(file);

    const imageElement = document.getElementById('account-avatar-image');
    imageElement.src = avatarPreviewUrl;
    imageElement.classList.remove('hidden');
    document.getElementById('account-avatar-initials').classList.add('hidden');
}

function resizeAvatar(file) {
    return new Promise((resolve, reject) => {
        const sourceUrl = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(sourceUrl);
            if (!image.naturalWidth || !image.naturalHeight) {
                reject(new Error('Tệp ảnh không có kích thước hợp lệ.'));
                return;
            }
            if (image.naturalWidth > 10000 || image.naturalHeight > 10000) {
                reject(new Error('Kích thước ảnh quá lớn. Vui lòng chọn ảnh khác.'));
                return;
            }

            const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            const context = canvas.getContext('2d');
            if (!context) {
                reject(new Error('Trình duyệt không thể xử lý ảnh này.'));
                return;
            }

            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            let avatar = canvas.toDataURL('image/webp', 0.82);
            if (!avatar.startsWith('data:image/webp;base64,')) {
                avatar = canvas.toDataURL('image/jpeg', 0.82);
            }
            if (avatar.length > 900000) {
                reject(new Error('Ảnh sau khi xử lý vẫn quá lớn. Vui lòng chọn ảnh khác.'));
                return;
            }
            resolve(avatar);
        };
        image.onerror = () => {
            URL.revokeObjectURL(sourceUrl);
            reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
        };
        image.src = sourceUrl;
    });
}

async function sendAccountRequest(path, payload, method = 'PUT') {
    const token = sessionStorage.getItem('travelai-auth-token');
    if (!token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');

    let response;
    try {
        response = await fetch(`http://localhost:5004/api/account/${path}`, {
            method,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });
    } catch (error) {
        throw new Error('Không kết nối được máy chủ. Hãy kiểm tra backend rồi thử lại.');
    }

    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
        throw new Error(result.message || 'Không thể cập nhật tài khoản lúc này.');
    }
    return result;
}

async function sendPasswordResetEmailFromAccount() {
    const user = getLoggedInUser();
    const button = document.getElementById('account-send-password-reset');
    if (!user || !user.email) {
        showInlineAccountFeedback('account-password-reset-feedback', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'error');
        return;
    }

    button.disabled = true;
    button.textContent = 'Đang gửi email...';
    try {
        const result = await sendAccountRequest('password-reset', {}, 'POST');
        showInlineAccountFeedback('account-password-reset-feedback', result.message, 'success');
    } catch (error) {
        console.error('Không thể gửi liên kết đặt lại mật khẩu:', error);
        showInlineAccountFeedback(
            'account-password-reset-feedback',
            error.message || 'Không thể gửi email lúc này. Vui lòng thử lại sau.',
            'error'
        );
    } finally {
        button.disabled = false;
        button.textContent = 'Đổi mật khẩu';
    }
}

async function submitAvatarUpdate(event) {
    event.preventDefault();
    const user = getLoggedInUser();
    const button = document.getElementById('account-avatar-submit');

    if (!user || !user.email) {
        showAvatarFeedback('Ảnh đại diện: phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'error');
        return;
    }
    if (!selectedAvatarFile) {
        showAvatarFeedback('Ảnh đại diện: vui lòng chọn ảnh trước khi cập nhật.', 'error');
        return;
    }
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang cập nhật ảnh...';
    try {
        const avatar = await resizeAvatar(selectedAvatarFile);
        const result = await sendAccountRequest('avatar', { avatar });
        const { token, ...userProfile } = user;
        const updatedUser = { ...userProfile, avatar: result.data.avatar };
        localStorage.setItem('user', JSON.stringify(updatedUser));
        updateAuthUI();
        updateAccountModalAvatar(updatedUser);
        document.getElementById('account-avatar-file').value = '';
        selectedAvatarFile = null;
        if (avatarPreviewUrl) {
            URL.revokeObjectURL(avatarPreviewUrl);
            avatarPreviewUrl = null;
        }
        showAvatarFeedback(result.message || 'Cập nhật ảnh đại diện thành công.', 'success');
    } catch (error) {
        console.error('Không thể cập nhật ảnh đại diện:', error);
        showAvatarFeedback(`Ảnh đại diện: ${error.message || 'không thể cập nhật lúc này.'}`, 'error');
    } finally {
        button.disabled = false;
        button.innerHTML = '<i class="fa-solid fa-cloud-arrow-up mr-2"></i>Cập Nhật Ảnh';
    }
}

async function submitPasswordChange(event) {
    event.preventDefault();
    const user = getLoggedInUser();
    const currentPassword = document.getElementById('account-current-password').value;
    const newPassword = document.getElementById('account-new-password').value;
    const confirmPassword = document.getElementById('account-confirm-password').value;
    const button = document.getElementById('account-password-submit');

    if (!user || !user.email) {
        showAccountFeedback('Đổi mật khẩu: phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'error');
        return;
    }
    if (!currentPassword || !newPassword || !confirmPassword) {
        showAccountFeedback('Vui lòng nhập đầy đủ cả 3 ô mật khẩu.', 'error');
        return;
    }
    if (newPassword.length < 8) {
        showAccountFeedback('Mật khẩu mới phải có ít nhất 8 ký tự.', 'error');
        return;
    }
    if (newPassword.length > 128) {
        showAccountFeedback('Mật khẩu mới không được vượt quá 128 ký tự.', 'error');
        return;
    }
    if (newPassword !== confirmPassword) {
        showAccountFeedback('Mật khẩu nhập lại không khớp với mật khẩu mới.', 'error');
        return;
    }

    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Đang đổi mật khẩu...';
    try {
        await sendAccountRequest('password', { currentPassword, newPassword });
        document.getElementById('account-password-form').reset();
        resetPasswordVisibility();
        showAccountFeedback('Đã cập nhật mật khẩu.', 'success');
    } catch (error) {
        console.error('Không thể đổi mật khẩu:', error);
        const message = error.message || 'Không thể cập nhật mật khẩu lúc này.';
        showAccountFeedback(
            /mật khẩu hiện tại không chính xác/i.test(message)
                ? 'Mật khẩu hiện tại chưa đúng.'
                : `Đổi mật khẩu: ${message}`,
            'error'
        );
    } finally {
        button.disabled = false;
        button.innerHTML = '<i class="fa-solid fa-key mr-2"></i>Đổi Mật Khẩu';
    }
}

document.getElementById('account-avatar-file').addEventListener('change', handleAvatarFileSelection);
document.getElementById('account-avatar-form').addEventListener('submit', submitAvatarUpdate);
document.getElementById('account-password-form').addEventListener('submit', submitPasswordChange);
document.getElementById('account-send-password-reset').addEventListener('click', sendPasswordResetEmailFromAccount);
document.querySelectorAll('#account-password-form input[type="password"]').forEach(input => {
    input.addEventListener('input', clearPasswordFeedback);
});
document.querySelectorAll('[data-password-toggle]').forEach(button => {
    button.addEventListener('click', () => togglePasswordVisibility(button));
});
document.getElementById('account-modal').addEventListener('click', event => {
    if (event.target.id === 'account-modal') closeAccountModal();
});
window.addEventListener('storage', event => {
    const user = getLoggedInUser();
    if (!user || !user.id || event.key !== getPasswordResetStatusKey(user.id) || !event.newValue) return;
    const completedAt = Number(event.newValue);
    if (Number.isFinite(completedAt) && Date.now() - completedAt <= PASSWORD_RESET_STATUS_TTL_MS) {
        showPasswordResetCompleteFeedback();
    }
});
document.addEventListener('keydown', event => {
    const modal = document.getElementById('account-modal');
    if (event.key === 'Escape' && !modal.classList.contains('hidden')) closeAccountModal();
});
