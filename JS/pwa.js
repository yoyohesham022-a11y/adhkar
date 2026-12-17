const installButton = document.getElementById("installAppButton")
const installStatus = document.getElementById("installStatus")
const platformPicker = document.getElementById("platformOverride")
const detectedSystem = document.getElementById("detectedSystem")
const detectedBrowser = document.getElementById("detectedBrowser")
const deviceBadge = document.getElementById("deviceBadge")
const deviceRecommendation = document.getElementById("deviceRecommendation")
const deviceIcon = document.getElementById("deviceIcon")
let installPrompt = null
let platformOverride = "auto"
const deviceInfo = detectDevice()

if (installButton && installStatus) {
    window.addEventListener("beforeinstallprompt", event => {
        event.preventDefault()
        installPrompt = event
        renderPlatformRecommendation()
    })

    window.addEventListener("appinstalled", () => {
        installPrompt = null
        installStatus.textContent = "تم تثبيت أذكار على جهازك."
        installButton.disabled = true
    })

    installButton.addEventListener("click", async () => {
        if (isAppInstalled()) {
            installStatus.textContent = "أذكار مثبت بالفعل على جهازك."
            return
        }

        const recommendation = getPlatformRecommendation()
        if (!recommendation.installable) {
            installStatus.textContent = recommendation.message
            return
        }

        if (!installPrompt) {
            installStatus.textContent = recommendation.instructions
            return
        }

        installButton.disabled = true
        try {
            const promptEvent = installPrompt
            installPrompt = null
            await promptEvent.prompt()
            const choice = await promptEvent.userChoice
            installStatus.textContent = choice.outcome === "accepted"
                ? "جارٍ تثبيت أذكار على جهازك."
                : "تقدر تثبّت أذكار في أي وقت من قائمة المتصفح."
        } catch (error) {
            console.error("مش قادرين نفتح نافذة تثبيت التطبيق.", error)
            installStatus.textContent = recommendation.instructions
        } finally {
            renderPlatformRecommendation()
        }
    })

    if (platformPicker) {
        platformPicker.addEventListener("change", () => {
            platformOverride = platformPicker.value
            renderPlatformRecommendation()
        })
    }

    renderDeviceSummary()
    renderPlatformRecommendation()
}

function detectDevice() {
    const userAgent = navigator.userAgent || ""
    const clientPlatform = navigator.userAgentData?.platform || navigator.platform || ""
    const isIPad = /iPad/i.test(userAgent) ||
        (clientPlatform === "MacIntel" && navigator.maxTouchPoints > 1)
    const browser = detectBrowser(userAgent)

    if (isIPad || /iPhone|iPod/i.test(userAgent)) {
        const versionMatch = userAgent.match(/(?:iPhone OS|CPU OS)\s(\d+)[._](\d+)/i)
        const version = versionMatch ? Number(versionMatch[1]) : null
        return {
            family: isIPad ? "iPadOS" : "iOS",
            key: "ios",
            version,
            browser,
            label: version ? `${isIPad ? "iPadOS" : "iOS"} ${version}` : isIPad ? "iPadOS" : "iOS"
        }
    }

    if (/Android/i.test(userAgent) || /Android/i.test(clientPlatform)) {
        const versionMatch = userAgent.match(/Android\s([\d.]+)/i)
        const version = versionMatch ? Number.parseInt(versionMatch[1], 10) : null
        return {
            family: "Android",
            key: "android",
            version,
            browser,
            label: version ? `Android ${version}` : "Android"
        }
    }

    if (/Windows/i.test(userAgent) || /Windows/i.test(clientPlatform) || /^Win/i.test(clientPlatform)) {
        const versionMatch = userAgent.match(/Windows NT\s([\d.]+)/i)
        const windowsVersion = versionMatch?.[1]
        const key = windowsVersion === "6.2" || windowsVersion === "6.3"
            ? "windows8"
            : windowsVersion === "6.1" || windowsVersion === "6.0"
                ? "unsupported"
                : "windows"
        const label = windowsVersion === "6.2"
            ? "Windows 8"
            : windowsVersion === "6.3"
                ? "Windows 8.1"
                : windowsVersion === "10.0"
                    ? "Windows 10 أو 11"
                    : key === "unsupported"
                        ? "إصدار Windows قديم"
                        : "Windows"
        return { family: "Windows", key, version: windowsVersion || null, browser, label }
    }

    if (/CrOS/i.test(userAgent) || /Chrome OS/i.test(clientPlatform)) {
        return { family: "ChromeOS", key: "linux", version: null, browser, label: "ChromeOS" }
    }

    if (/Macintosh|Mac OS X/i.test(userAgent) || /macOS|Mac/i.test(clientPlatform)) {
        return { family: "macOS", key: "macos", version: null, browser, label: "macOS" }
    }

    if (/Linux/i.test(userAgent) || /Linux/i.test(clientPlatform)) {
        return { family: "Linux", key: "linux", version: null, browser, label: "Linux" }
    }

    return { family: "غير معروف", key: "unknown", version: null, browser, label: "نظام غير معروف" }
}

function detectBrowser(userAgent) {
    if (/EdgA?|EdgiOS/i.test(userAgent)) return "Microsoft Edge"
    if (/SamsungBrowser/i.test(userAgent)) return "Samsung Internet"
    if (/CriOS/i.test(userAgent)) return "Google Chrome"
    if (/FxiOS|Firefox/i.test(userAgent)) return "Firefox"
    if (/Chrome/i.test(userAgent) && !/OPR|Opera/i.test(userAgent)) return "Google Chrome"
    if (/Safari/i.test(userAgent) && !/Chrome/i.test(userAgent)) return "Safari"
    if (/Opera|OPR/i.test(userAgent)) return "Opera"
    return "المتصفح الحالي"
}

function renderDeviceSummary() {
    if (!detectedSystem || !detectedBrowser || !deviceIcon) return
    detectedSystem.textContent = deviceInfo.label
    detectedBrowser.textContent = `المتصفح: ${deviceInfo.browser} · الفحص محلي`
    const iconName = deviceInfo.key === "windows" || deviceInfo.key === "windows8"
        ? "fa-brands fa-windows"
        : deviceInfo.key === "android"
            ? "fa-brands fa-android"
            : deviceInfo.key === "ios" || deviceInfo.key === "macos"
                ? "fa-brands fa-apple"
                : deviceInfo.key === "linux"
                    ? "fa-brands fa-linux"
                    : "fa-solid fa-laptop"
    const icon = document.createElement("i")
    icon.className = iconName
    icon.setAttribute("aria-hidden", "true")
    deviceIcon.replaceChildren(icon)
}

function getSelectedPlatform() {
    return platformOverride === "auto" ? deviceInfo.key : platformOverride
}

function getPlatformRecommendation() {
    const platform = getSelectedPlatform()
    const browser = deviceInfo.browser
    const isInstalled = isAppInstalled()
    const details = {
        android: {
            label: "Android",
            instructions: "من قائمة Chrome أو Edge اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»."
        },
        ios: {
            label: "iPhone وiPad",
            instructions: "افتح الموقع في Safari، واضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية»."
        },
        windows: {
            label: "Windows 10 و11",
            instructions: "في Chrome أو Edge اضغط رمز التثبيت بجوار شريط العنوان، أو افتح القائمة واختار «تثبيت التطبيق»."
        },
        windows8: {
            label: "Windows 8 و8.1",
            instructions: "التثبيت غير متاح على Windows 8 و8.1 حاليًا. تقدر تستخدم الموقع من المتصفح، ومفيش ملف تنزيل مستقل."
        },
        macos: {
            label: "macOS",
            instructions: "في Safari اختار File ثم Add to Dock، أو استخدم خيار تثبيت التطبيق في Chrome أو Edge."
        },
        linux: {
            label: "Linux وChromeOS",
            instructions: "في Chrome أو Edge افتح قائمة المتصفح واختار «تثبيت التطبيق»."
        },
        unsupported: {
            label: "إصدار غير مدعوم",
            instructions: "الإصدار المكتشف قديم. استخدم جهازًا أو متصفحًا مدعومًا؛ مفيش رابط تنزيل لهذا الإصدار."
        },
        unknown: {
            label: "نظام غير معروف",
            instructions: "اختار نظام جهازك من القائمة عشان تظهر لك خطوات التثبيت المناسبة."
        }
    }[platform] || {
        label: "نظام غير معروف",
        instructions: "اختار نظام جهازك من القائمة عشان تظهر لك خطوات التثبيت المناسبة."
    }

    let supported = platform !== "windows8" && platform !== "unsupported" && platform !== "unknown"
    let message = details.instructions

    if (platform === "android" && deviceInfo.key === "android" && deviceInfo.version !== null && deviceInfo.version < 12) {
        supported = false
        message = "الإصدار المكتشف أقدم من Android 12، ونسخة التطبيق مش مضمونة عليه."
    }
    if (platform === "ios" && deviceInfo.key === "ios" && deviceInfo.version !== null && deviceInfo.version < 18) {
        supported = false
        message = "الإصدار المكتشف أقدم من iOS 18، ونسخة التطبيق مش مضمونة عليه."
    }
    if (platform === "android" && deviceInfo.key === "android" && deviceInfo.version === null) {
        if (platformOverride === "auto") {
            supported = false
            message = `إصدار Android مش ظاهر للمتصفح؛ تأكد إنه 12 أو أحدث، واختاره يدويًا لتفعيل الإرشادات.`
        }
    }
    if (platform === "ios" && deviceInfo.key === "ios" && deviceInfo.version === null) {
        if (platformOverride === "auto") {
            supported = false
            message = `إصدار iOS مش ظاهر للمتصفح؛ تأكد إنه 18 أو أحدث، واختاره يدويًا لتفعيل الإرشادات.`
        }
    }
    if (platform === "macos" && deviceInfo.key === "macos" && platformOverride === "auto") {
        supported = false
        message = "إصدار macOS مش ظاهر للمتصفح؛ تأكد إنه Sequoia 15 أو أحدث واختاره يدويًا لتفعيل الإرشادات."
    }
    if (platform === "windows" && deviceInfo.key === "windows" && deviceInfo.version === null && platformOverride === "auto") {
        supported = false
        message = "إصدار Windows مش ظاهر للمتصفح؛ تأكد إنه 10 أو 11 واختاره يدويًا لتفعيل الإرشادات."
    }

    const browserNeedsChange =
        (platform === "windows" || platform === "macos" || platform === "linux") &&
        browser === "Firefox"
    if (browserNeedsChange) {
        message = `${details.instructions} للتثبيت، افتح الموقع في Chrome أو Edge.`
    }
    if (platform === "android" && !["Google Chrome", "Microsoft Edge", "Samsung Internet"].includes(browser)) {
        message = `${details.instructions} لو خيار التثبيت مش ظاهر، جرّب Chrome أو Edge.`
    }
    if (!window.isSecureContext) {
        supported = false
        message = "التثبيت يحتاج رابط HTTPS آمن. افتح الموقع المنشور وجرب مرة تانية."
    }

    const selectionMatchesDevice = platform === deviceInfo.key
    if (!selectionMatchesDevice && supported) {
        supported = false
        message = `الإرشادات دي لـ${details.label}، لكن الجهاز الحالي ظاهر كـ${deviceInfo.label}. افتح الموقع على الجهاز المطلوب.`
    }

    return {
        platform,
        label: details.label,
        message,
        instructions: details.instructions,
        installable: supported && !browserNeedsChange,
        installed: isInstalled
    }
}

function renderPlatformRecommendation() {
    if (!installButton || !installStatus) return
    const recommendation = getPlatformRecommendation()
    if (deviceBadge) {
        deviceBadge.textContent = platformOverride === "auto" ? "تحديد تلقائي" : "اختيار يدوي"
    }
    if (deviceRecommendation) {
        deviceRecommendation.textContent = recommendation.message
    }

    document.querySelectorAll(".platform-card").forEach(card => {
        const selected = card.dataset.platform === recommendation.platform
        card.classList.toggle("is-recommended", selected)
        if (selected) card.setAttribute("aria-current", "true")
        else card.removeAttribute("aria-current")
    })

    const label = installButton.querySelector("[data-install-label]")
    if (recommendation.installed) {
        installButton.disabled = true
        if (label) label.textContent = "مثبّت بالفعل"
        installStatus.textContent = "أذكار مثبت بالفعل على جهازك."
        return
    }

    installButton.disabled = !recommendation.installable
    if (label) {
        label.textContent = !recommendation.installable
            ? "غير متاح على هذا النظام"
            : installPrompt
                ? "ثبّت التطبيق الآن"
                : "اعرض طريقة التثبيت"
    }
    installStatus.textContent = recommendation.installable
        ? "نسخة ويب قابلة للتثبيت؛ مش ملف تطبيق أصلي."
        : recommendation.message
}

function isAppInstalled() {
    const standalone = typeof window.matchMedia === "function" &&
        window.matchMedia("(display-mode: standalone)").matches
    return standalone || navigator.standalone === true
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
    const scriptUrl = document.currentScript?.src
    if (!scriptUrl) {
        console.error("مش قادرين نحدد مكان تسجيل التطبيق للعمل دون اتصال.")
    } else {
        const workerUrl = new URL("../service-worker.js", scriptUrl)
        const scopeUrl = new URL("../", scriptUrl)
        navigator.serviceWorker.register(workerUrl, {
            scope: scopeUrl.pathname,
            updateViaCache: "none"
        }).catch(error => {
            console.error("مش قادرين نسجل التطبيق للعمل دون اتصال.", error)
        })
    }
}
