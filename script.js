document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const passwordDisplay = document.getElementById('password-display');
    const copyBtn = document.getElementById('copy-btn');
    const regenerateBtn = document.getElementById('regenerate-btn');
    const themeToggle = document.getElementById('theme-toggle');
    const lengthSlider = document.getElementById('length-slider');
    const lengthVal = document.getElementById('length-val');
    
    // Character Set Options
    const optUppercase = document.getElementById('opt-uppercase');
    const optLowercase = document.getElementById('opt-lowercase');
    const optNumbers = document.getElementById('opt-numbers');
    const optSymbols = document.getElementById('opt-symbols');
    
    // Advanced Options
    const optExcludeSimilar = document.getElementById('opt-exclude-similar');
    const optNoDuplicate = document.getElementById('opt-no-duplicate');
    const optReadable = document.getElementById('opt-readable');
    
    // Strength Indicators
    const strengthBadge = document.getElementById('strength-badge');
    const strengthMeterFill = document.getElementById('strength-meter-fill');
    const entropyText = document.getElementById('entropy-text');
    const timeToCrack = document.getElementById('time-to-crack');
    
    // History & Toast Container
    const historyList = document.getElementById('history-list');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    const toastContainer = document.getElementById('toast-container');

    // State Variables
    let history = JSON.parse(localStorage.getItem('aegispass_history')) || [];

    // Character Sets Definitions
    const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
    const NUMBER_CHARS = '0123456789';
    const SYMBOL_CHARS = '!@#$%^&*()_+-=[]{}|;:\',.<>?/';
    const CONFUSING_CHARS = /[oO0Il1i|]/g;

    // Readable Consonants/Vowels (excluding confusing characters if needed)
    const READABLE_CONSONANTS = 'bcdfghjklmnpqrstvwxyz';
    const READABLE_VOWELS = 'aeiou';

    // Theme Switch Logic
    const currentTheme = localStorage.getItem('aegispass_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);

    themeToggle.addEventListener('click', () => {
        const theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('aegispass_theme', theme);
    });

    // Length Slider Logic
    lengthSlider.addEventListener('input', (e) => {
        lengthVal.textContent = e.target.value;
        triggerGeneration();
    });

    // Toggle Config Controls to Auto-Generate Passwords
    const configControls = [
        optUppercase, optLowercase, optNumbers, optSymbols,
        optExcludeSimilar, optNoDuplicate, optReadable
    ];

    configControls.forEach(control => {
        control.addEventListener('change', () => {
            // Enable/disable sub-dependencies
            if (control === optReadable && optReadable.checked) {
                // Readable passwords alternate letters, so symbols/numbers might be customized
                // Keep options active but we tweak the algorithm
            }
            triggerGeneration();
        });
    });

    // Regenerate Button Click
    regenerateBtn.addEventListener('click', () => {
        const iconWrapper = regenerateBtn.querySelector('.spin-on-click');
        iconWrapper.classList.add('active');
        triggerGeneration();
        setTimeout(() => {
            iconWrapper.classList.remove('active');
        }, 300);
    });

    // Copy Button Click
    copyBtn.addEventListener('click', () => {
        const password = passwordDisplay.value;
        if (password && password !== 'Click Generate') {
            copyToClipboard(password);
        }
    });

    // Clear History Click
    clearHistoryBtn.addEventListener('click', () => {
        history = [];
        localStorage.removeItem('aegispass_history');
        renderHistory();
        showToast('Password history cleared!');
    });

    // Initial Generation & History Render
    renderHistory();
    triggerGeneration();

    /* ==========================================================================
       Password Generation Engines
       ========================================================================== */
    function triggerGeneration() {
        try {
            const password = generatePassword();
            passwordDisplay.value = password;
            analyzePasswordStrength(password);
            
            // Add to history only if valid and not identical to the last one
            if (password && (history.length === 0 || history[0] !== password)) {
                addToHistory(password);
            }
        } catch (error) {
            passwordDisplay.value = '';
            passwordDisplay.placeholder = error.message;
            resetStrengthIndicators();
        }
    }

    function generatePassword() {
        const length = parseInt(lengthSlider.value, 10);
        const useUppercase = optUppercase.checked;
        const useLowercase = optLowercase.checked;
        const useNumbers = optNumbers.checked;
        const useSymbols = optSymbols.checked;
        const excludeSimilar = optExcludeSimilar.checked;
        const uniqueCharsOnly = optNoDuplicate.checked;
        const isReadable = optReadable.checked;

        // Validation: Must select at least one character set
        if (!useUppercase && !useLowercase && !useNumbers && !useSymbols) {
            throw new Error('Select at least one set');
        }

        // Readable generation algorithm
        if (isReadable) {
            return generateReadablePassword(length, useUppercase, useLowercase, useNumbers, useSymbols, excludeSimilar, uniqueCharsOnly);
        }

        // Regular Cryptographic Generation
        let charPool = '';
        let mandatoryChars = [];

        // Build character pool and ensure at least 1 character from each chosen pool
        if (useUppercase) {
            let pool = excludeSimilar ? UPPERCASE_CHARS.replace(CONFUSING_CHARS, '') : UPPERCASE_CHARS;
            if (pool) {
                charPool += pool;
                mandatoryChars.push(getRandomCharFromString(pool));
            }
        }
        if (useLowercase) {
            let pool = excludeSimilar ? LOWERCASE_CHARS.replace(CONFUSING_CHARS, '') : LOWERCASE_CHARS;
            if (pool) {
                charPool += pool;
                mandatoryChars.push(getRandomCharFromString(pool));
            }
        }
        if (useNumbers) {
            let pool = excludeSimilar ? NUMBER_CHARS.replace(CONFUSING_CHARS, '') : NUMBER_CHARS;
            if (pool) {
                charPool += pool;
                mandatoryChars.push(getRandomCharFromString(pool));
            }
        }
        if (useSymbols) {
            let pool = excludeSimilar ? SYMBOL_CHARS.replace(CONFUSING_CHARS, '') : SYMBOL_CHARS;
            if (pool) {
                charPool += pool;
                mandatoryChars.push(getRandomCharFromString(pool));
            }
        }

        if (charPool.length === 0) {
            throw new Error('Pool is empty');
        }

        if (uniqueCharsOnly && length > charPool.length) {
            throw new Error('Length exceeds unique chars');
        }

        let password = [];

        // Add mandatory characters first to ensure complexity constraint is satisfied
        // (will be shuffled later)
        const initialCount = Math.min(mandatoryChars.length, length);
        for (let i = 0; i < initialCount; i++) {
            password.push(mandatoryChars[i]);
        }

        // Fill up remaining length
        while (password.length < length) {
            const randomChar = getRandomCharFromString(charPool);
            if (uniqueCharsOnly && password.includes(randomChar)) {
                continue;
            }
            password.push(randomChar);
        }

        // Fisher-Yates Shuffle to mix mandatory characters
        for (let i = password.length - 1; i > 0; i--) {
            const j = getRandomInt(0, i + 1);
            [password[i], password[j]] = [password[j], password[i]];
        }

        return password.join('');
    }

    // Pseudo-pronounceable "readable" password generation
    function generateReadablePassword(length, useUpper, useLower, useNumbers, useSymbols, excludeSimilar, uniqueOnly) {
        let consonants = useLower ? READABLE_CONSONANTS : '';
        if (useUpper) consonants += READABLE_CONSONANTS.toUpperCase();
        let vowels = useLower ? READABLE_VOWELS : '';
        if (useUpper) vowels += READABLE_VOWELS.toUpperCase();

        if (excludeSimilar) {
            consonants = consonants.replace(CONFUSING_CHARS, '');
            vowels = vowels.replace(CONFUSING_CHARS, '');
        }

        if (!consonants || !vowels) {
            // Fallback if no letters are chosen for readable password
            throw new Error('Enable upper/lower for readability');
        }

        let password = '';
        let isConsonant = getRandomInt(0, 2) === 0;

        // Build word-like blocks alternating consonants and vowels
        while (password.length < length) {
            let char = '';
            if (isConsonant) {
                char = getRandomCharFromString(consonants);
            } else {
                char = getRandomCharFromString(vowels);
            }

            // Exclude duplicate characters if option selected
            if (uniqueOnly && password.includes(char)) {
                isConsonant = !isConsonant; // alternate regardless to keep structural integrity
                // Prevent infinite loop if pool runs dry
                let hasOption = false;
                const pool = isConsonant ? consonants : vowels;
                for (let c of pool) {
                    if (!password.includes(c)) {
                        hasOption = true;
                        break;
                    }
                }
                if (!hasOption) {
                    // Fail gracefully and drop uniqueness constraint for this char
                    char = getRandomCharFromString(pool);
                } else {
                    continue;
                }
            }

            password += char;
            isConsonant = !isConsonant;
        }

        // Split into array to optionally insert symbols and numbers
        let arr = password.split('');

        // Interleave numbers and symbols if requested without ruining too much readability
        // (usually at boundaries or ends)
        if (useNumbers) {
            let numbersPool = excludeSimilar ? NUMBER_CHARS.replace(CONFUSING_CHARS, '') : NUMBER_CHARS;
            const insertCount = Math.max(1, Math.floor(length / 6));
            for (let i = 0; i < insertCount; i++) {
                const idx = getRandomInt(1, arr.length - 1);
                arr[idx] = getRandomCharFromString(numbersPool);
            }
        }

        if (useSymbols) {
            let symbolsPool = excludeSimilar ? SYMBOL_CHARS.replace(CONFUSING_CHARS, '') : SYMBOL_CHARS;
            const insertCount = Math.max(1, Math.floor(length / 8));
            for (let i = 0; i < insertCount; i++) {
                const idx = getRandomInt(1, arr.length - 1);
                arr[idx] = getRandomCharFromString(symbolsPool);
            }
        }

        return arr.join('').substring(0, length);
    }

    /* ==========================================================================
       Cryptographic Utilities
       ========================================================================== */
    function getRandomInt(min, max) {
        const range = max - min;
        if (range <= 0) return min;

        // Generate a 32-bit cryptographically secure random number
        const randomBuffer = new Uint32Array(1);
        window.crypto.getRandomValues(randomBuffer);

        // Map integer to desired range safely
        return min + (randomBuffer[0] % range);
    }

    function getRandomCharFromString(str) {
        if (!str) return '';
        const idx = getRandomInt(0, str.length);
        return str.charAt(idx);
    }

    /* ==========================================================================
       Entropy & Strength Evaluation
       ========================================================================== */
    function analyzePasswordStrength(password) {
        if (!password) {
            resetStrengthIndicators();
            return;
        }

        // 1. Calculate Pool Size based on character types in the generated password
        let poolSize = 0;
        let hasUpper = false;
        let hasLower = false;
        let hasDigit = false;
        let hasSpecial = false;

        for (let char of password) {
            if (UPPERCASE_CHARS.includes(char)) hasUpper = true;
            else if (LOWERCASE_CHARS.includes(char)) hasLower = true;
            else if (NUMBER_CHARS.includes(char)) hasDigit = true;
            else if (SYMBOL_CHARS.includes(char)) hasSpecial = true;
        }

        if (hasUpper) poolSize += 26;
        if (hasLower) poolSize += 26;
        if (hasDigit) poolSize += 10;
        if (hasSpecial) poolSize += 30;

        if (poolSize === 0) poolSize = 1;

        // 2. Entropy = L * log2(Pool)
        const entropy = password.length * Math.log2(poolSize);
        entropyText.textContent = `Entropy: ${entropy.toFixed(1)} bits`;

        // 3. Crack Time Estimate
        // Assuming 10 billion guesses/sec (highly parallelized hardware cracking tool)
        const guessesPerSec = 10000000000;
        const totalGuesses = Math.pow(2, entropy);
        const timeInSeconds = totalGuesses / guessesPerSec;

        let timeStr = '';
        if (timeInSeconds < 1) {
            timeStr = 'Instant';
        } else if (timeInSeconds < 60) {
            timeStr = '< 1 minute';
        } else if (timeInSeconds < 3600) {
            timeStr = `${Math.round(timeInSeconds / 60)} mins`;
        } else if (timeInSeconds < 86400) {
            timeStr = `${Math.round(timeInSeconds / 3600)} hours`;
        } else if (timeInSeconds < 31536000) {
            timeStr = `${Math.round(timeInSeconds / 86400)} days`;
        } else if (timeInSeconds < 3153600000) {
            timeStr = `${Math.round(timeInSeconds / 31536000)} years`;
        } else if (timeInSeconds < 315360000000) {
            timeStr = `${Math.round(timeInSeconds / 3153600000)} centuries`;
        } else {
            timeStr = 'Eons';
        }
        timeToCrack.textContent = `Crack time: ~ ${timeStr}`;

        // 4. Map to Badges and Meter Progress
        let pct = 0;
        let badgeText = '';
        let badgeClass = '';
        let fillClass = '';

        if (entropy < 40) {
            pct = Math.min(25, (entropy / 40) * 25);
            badgeText = 'Weak';
            badgeClass = 'text-weak';
            fillClass = 'strength-weak';
        } else if (entropy < 60) {
            pct = 25 + ((entropy - 40) / 20) * 25;
            badgeText = 'Medium';
            badgeClass = 'text-medium';
            fillClass = 'strength-medium';
        } else if (entropy < 80) {
            pct = 50 + ((entropy - 60) / 20) * 25;
            badgeText = 'Strong';
            badgeClass = 'text-strong';
            fillClass = 'strength-strong';
        } else {
            pct = Math.min(100, 75 + ((entropy - 80) / 40) * 25);
            badgeText = 'Secure';
            badgeClass = 'text-secure';
            fillClass = 'strength-secure';
        }

        // Apply visual states
        strengthBadge.className = `badge ${badgeClass}`;
        strengthBadge.textContent = badgeText;
        
        strengthMeterFill.className = `strength-fill ${fillClass}`;
        strengthMeterFill.style.width = `${pct}%`;
    }

    function resetStrengthIndicators() {
        strengthBadge.className = 'badge text-weak';
        strengthBadge.textContent = 'Too Weak';
        strengthMeterFill.className = 'strength-fill strength-weak';
        strengthMeterFill.style.width = '0%';
        entropyText.textContent = 'Entropy: 0 bits';
        timeToCrack.textContent = 'Crack time: Instant';
    }

    /* ==========================================================================
       History Management
       ========================================================================== */
    function addToHistory(password) {
        // Shift history list
        history.unshift(password);
        if (history.length > 5) {
            history.pop();
        }
        localStorage.setItem('aegispass_history', JSON.stringify(history));
        renderHistory();
    }

    function renderHistory() {
        historyList.innerHTML = '';
        
        if (history.length === 0) {
            historyList.innerHTML = '<p class="empty-history-text">No passwords generated yet.</p>';
            return;
        }

        history.forEach((pw) => {
            const item = document.createElement('div');
            item.className = 'history-item';
            
            const maskedPw = pw.length > 20 ? pw.substring(0, 18) + '...' : pw;

            item.innerHTML = `
                <span class="history-pw-text" title="${pw}">${maskedPw}</span>
                <div class="history-actions">
                    <button class="history-copy-btn" title="Copy password">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                    </button>
                </div>
            `;

            // Copy button logic inside history list
            item.querySelector('.history-copy-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                copyToClipboard(pw);
            });

            // Double click anywhere on history item to copy
            item.addEventListener('click', () => {
                copyToClipboard(pw);
            });

            historyList.appendChild(item);
        });
    }

    /* ==========================================================================
       Toasts & Clipboard Integration
       ========================================================================== */
    function copyToClipboard(text) {
        navigator.clipboard.writeText(text)
            .then(() => {
                showToast('Password copied to clipboard!');
                animateCopyButton();
            })
            .catch(() => {
                // Fallback copy method if navigator.clipboard fails
                const textArea = document.createElement('textarea');
                textArea.value = text;
                textArea.style.position = 'fixed';
                document.body.appendChild(textArea);
                textArea.focus();
                textArea.select();
                try {
                    document.execCommand('copy');
                    showToast('Password copied to clipboard!');
                    animateCopyButton();
                } catch (err) {
                    showToast('Failed to copy password.');
                }
                document.body.removeChild(textArea);
            });
    }

    function animateCopyButton() {
        const btnText = copyBtn.querySelector('.btn-text');
        const originalText = btnText.textContent;
        
        btnText.textContent = 'Copied!';
        copyBtn.classList.add('primary');

        setTimeout(() => {
            btnText.textContent = originalText;
            copyBtn.classList.remove('primary');
        }, 1500);
    }

    function showToast(message) {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerHTML = `
            <svg class="toast-success-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            <span>${message}</span>
        `;
        
        toastContainer.appendChild(toast);

        // Remove toast from DOM after animations complete (3s total)
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }
});
