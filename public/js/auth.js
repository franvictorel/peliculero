
(() => {

    // =========================
    // DOM ELEMENTS
    // =========================

    const guestNavigation = document.getElementById('guest-navigation');
    const userNavigation = document.getElementById('user-navigation');

    const openLogin = document.getElementById('open-login');
    const openRegister = document.getElementById('open-register');

    const userMenuToggle = document.getElementById('user-menu-toggle');
    const userMenu = document.getElementById('user-menu');

    const userAvatar = document.getElementById('user-avatar');
    const navUsername = document.getElementById('nav-username');
    const menuUsername = document.getElementById('menu-username');
    const menuEmail = document.getElementById('menu-email');

    const logoutButton = document.getElementById('logout-button');

    const authModal = document.getElementById('auth-modal');
    const closeAuthModal = document.getElementById('close-auth-modal');

    const authTitle = document.getElementById('auth-title');
    const authSubtitle = document.getElementById('auth-subtitle');

    const authForm = document.getElementById('auth-form');
    const usernameField = document.getElementById('username-field');

    const usernameInput = document.getElementById('auth-username');
    const emailInput = document.getElementById('auth-email');
    const passwordInput = document.getElementById('auth-password');

    const passwordHint = document.getElementById('password-hint');
    const togglePassword = document.getElementById('toggle-password');

    const authSubmit = document.getElementById('auth-submit');
    const authMessage = document.getElementById('auth-message');

    const authSwitchText = document.getElementById('auth-switch-text');
    const authSwitchButton = document.getElementById('auth-switch-button');


    // =========================
    // STATE
    // =========================

    let currentUser = null;
    let authMode = 'login';
    let isSubmitting = false;


    // =========================
    // API
    // =========================

    async function authRequest(endpoint, method = 'GET', body) {

        const options = {
            method,
            credentials: 'same-origin'
        };

        if (body !== undefined) {

            options.headers = {
                'Content-Type': 'application/json'
            };

            options.body = JSON.stringify(body);
        }

        const response = await fetch(
            `/api/auth/${endpoint}`,
            options
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {

            const error = new Error(
                data.message || 'No se pudo completar la solicitud.'
            );

            error.status = response.status;

            throw error;
        }

        return data;
    }


    // =========================
    // USER SESSION
    // =========================

    function setCurrentUser(user) {

        currentUser = user;

        renderNavigation();

        document.dispatchEvent(
            new CustomEvent('auth:changed', {
                detail: {
                    user: currentUser
                }
            })
        );
    }

    function renderNavigation() {

        const isAuthenticated = Boolean(currentUser);

        guestNavigation.hidden = isAuthenticated;
        userNavigation.hidden = !isAuthenticated;

        closeUserMenu();

        if (!currentUser) {

            userAvatar.textContent = '';
            navUsername.textContent = '';
            menuUsername.textContent = '';
            menuEmail.textContent = '';

            return;
        }

        userAvatar.textContent =
            currentUser.username.charAt(0).toUpperCase();

        navUsername.textContent = currentUser.username;
        menuUsername.textContent = currentUser.username;
        menuEmail.textContent = currentUser.email;
    }

    async function initializeSession() {

        try {

            const data = await authRequest('me');

            setCurrentUser(data.user);

        } catch (error) {

            if (error.status !== 401) {
                console.error('Session check error:', error.message);
            }

            setCurrentUser(null);
        }
    }


    // =========================
    // AUTH MODAL
    // =========================

    function setAuthMode(mode) {

        authMode = mode;

        const isRegister = mode === 'register';

        usernameField.hidden = !isRegister;
        usernameInput.disabled = !isRegister;
        usernameInput.required = isRegister;

        passwordHint.hidden = !isRegister;

        passwordInput.minLength = isRegister ? 8 : 1;

        passwordInput.autocomplete = isRegister
            ? 'new-password'
            : 'current-password';

        authTitle.textContent = isRegister
            ? 'Tu historia empieza acá.'
            : 'Volvé a tu cine.';

        authSubtitle.textContent = isRegister
            ? 'Descubrí, guardá y compartí las películas que te apasionan.'
            : 'Tu próxima película te está esperando.';

        authSubmit.textContent = isRegister
            ? 'Crear cuenta'
            : 'Iniciar sesión';

        authSwitchText.textContent = isRegister
            ? '¿Ya tenés cuenta?'
            : '¿Todavía no tenés cuenta?';

        authSwitchButton.textContent = isRegister
            ? 'Iniciá sesión'
            : 'Registrate';

        clearMessage();
        hidePassword();
    }

    function openAuthModal(mode = 'login') {

        if (isSubmitting) {
            return;
        }

        authForm.reset();

        setAuthMode(mode);

        if (!authModal.open) {
            authModal.showModal();
        }

        if (mode === 'register') {
            usernameInput.focus();
        } else {
            emailInput.focus();
        }
    }

    function closeModal() {

        if (isSubmitting) {
            return;
        }

        authModal.close();
    }

    function resetModal() {

        authForm.reset();

        clearMessage();
        hidePassword();
    }


    // =========================
    // PASSWORD VISIBILITY
    // =========================

    function hidePassword() {

        passwordInput.type = 'password';

        togglePassword.textContent = 'Ver';

        togglePassword.setAttribute('aria-pressed', 'false');
    }

    function togglePasswordVisibility() {

        const isHidden = passwordInput.type === 'password';

        passwordInput.type = isHidden
            ? 'text'
            : 'password';

        togglePassword.textContent = isHidden
            ? 'Ocultar'
            : 'Ver';

        togglePassword.setAttribute(
            'aria-pressed',
            String(isHidden)
        );
    }


    // =========================
    // MESSAGES AND LOADING
    // =========================

    function showMessage(message, type = 'error') {

        authMessage.textContent = message;
        authMessage.className = `auth-message ${type}`;
        authMessage.hidden = false;
    }

    function clearMessage() {

        authMessage.textContent = '';
        authMessage.hidden = true;
        authMessage.className = 'auth-message';
    }

    function setSubmitting(value) {

        isSubmitting = value;

        authSubmit.disabled = value;
        authSwitchButton.disabled = value;
        closeAuthModal.disabled = value;

        usernameInput.disabled = value || authMode !== 'register';
        emailInput.disabled = value;
        passwordInput.disabled = value;
        togglePassword.disabled = value;

        authForm.setAttribute('aria-busy', String(value));

        if (value) {

            authSubmit.textContent = authMode === 'register'
                ? 'Creando cuenta...'
                : 'Iniciando sesión...';

        } else {

            authSubmit.textContent = authMode === 'register'
                ? 'Crear cuenta'
                : 'Iniciar sesión';
        }
    }


    // =========================
    // REGISTER AND LOGIN
    // =========================

    async function handleAuthSubmit(event) {

        event.preventDefault();

        if (isSubmitting) {
            return;
        }

        clearMessage();

        const email = emailInput.value.trim();
        const password = passwordInput.value;

        const body = {
            email,
            password
        };

        const isRegister = authMode === 'register';

        if (isRegister) {

            body.username = usernameInput.value.trim();
        }

        if (new TextEncoder().encode(password).length > 72) {

            showMessage(
                'La contraseña no puede superar los 72 bytes.'
            );

            return;
        }

        setSubmitting(true);

        try {

            if (isRegister) {

                await authRequest('register', 'POST', body);

                setAuthMode('login');

                passwordInput.value = '';

                showMessage(
                    '¡Tu cuenta fue creada! Ya podés iniciar sesión.',
                    'success'
                );

            } else {

                const data = await authRequest(
                    'login',
                    'POST',
                    body
                );

                setCurrentUser(data.user);

                authModal.close();
            }

        } catch (error) {

            showMessage(error.message);

        } finally {

            setSubmitting(false);

            if (authModal.open && isRegister && authMode === 'login') {
                passwordInput.focus();
            }
        }
    }


    // =========================
    // USER MENU
    // =========================

    function closeUserMenu() {

        userMenu.hidden = true;

        userMenuToggle.setAttribute(
            'aria-expanded',
            'false'
        );
    }

    function toggleUserMenu() {

        const willOpen = userMenu.hidden;

        userMenu.hidden = !willOpen;

        userMenuToggle.setAttribute(
            'aria-expanded',
            String(willOpen)
        );
    }


    // =========================
    // LOGOUT
    // =========================

    async function handleLogout() {

        if (logoutButton.disabled) {
            return;
        }

        logoutButton.disabled = true;

        try {

            await authRequest('logout', 'POST');

            setCurrentUser(null);

            openLogin.focus();

        } catch (error) {

            console.error('Logout error:', error.message);

            alert(
                'No se pudo cerrar sesión. Intentá nuevamente.'
            );

        } finally {

            logoutButton.disabled = false;
        }
    }


    // =========================
    // EVENTS
    // =========================

    openLogin.addEventListener('click', () => {
        openAuthModal('login');
    });

    openRegister.addEventListener('click', () => {
        openAuthModal('register');
    });

    closeAuthModal.addEventListener('click', closeModal);

    authModal.addEventListener('close', resetModal);

    authModal.addEventListener('cancel', (event) => {

        if (isSubmitting) {
            event.preventDefault();
        }
    });

    authModal.addEventListener('click', (event) => {

        if (event.target === authModal) {

            const rect = authModal.getBoundingClientRect();

            const outside =
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom;

            if (outside) {
                closeModal();
            }
        }
    });

    authSwitchButton.addEventListener('click', () => {

        if (isSubmitting) {
            return;
        }

        passwordInput.value = '';

        setAuthMode(
            authMode === 'login' ? 'register' : 'login'
        );
    });

    togglePassword.addEventListener(
        'click',
        togglePasswordVisibility
    );

    authForm.addEventListener('submit', handleAuthSubmit);

    userMenuToggle.addEventListener('click', toggleUserMenu);

    logoutButton.addEventListener('click', handleLogout);

    document.addEventListener('click', (event) => {

        if (!userNavigation.contains(event.target)) {
            closeUserMenu();
        }
    });

    document.addEventListener('keydown', (event) => {

        if (event.key === 'Escape' && !userMenu.hidden) {

            closeUserMenu();

            userMenuToggle.focus();
        }
    });


    // =========================
    // PUBLIC AUTH INTERFACE
    // =========================

    window.PeliculeroAuth = {

        getUser() {
            return currentUser ? { ...currentUser } : null;
        },

        isAuthenticated() {
            return Boolean(currentUser);
        },

        openLogin() {
            openAuthModal('login');
        },

        openRegister() {
            openAuthModal('register');
        },

        refreshSession() {
            return initializeSession();
        }
    };

    // Personal library navigation

    document.querySelectorAll('[data-library-link]').forEach(button => {

        button.addEventListener('click', () => {

            const status = button.dataset.libraryLink;

            window.location.href = `/library.html?status=${status}`;
        });
    });

    // Personal profile navigation

    document.querySelectorAll('[data-profile-link]').forEach(button => {

        button.addEventListener('click', () => {

            if (!currentUser) {
                openAuthModal('login');
                return;
            }

            const username = encodeURIComponent(
                currentUser.username
            );

            window.location.href =
                `/profile.html?username=${username}`;
        });
    });

    // =========================
    // INITIALIZATION
    // =========================

    initializeSession();

})();
