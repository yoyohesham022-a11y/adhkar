;(() => {
    const config = window.ADHKAR_SUPABASE_CONFIG || {}
    const sessionKey = "adhkar-supabase-session-v1"
    const syncPrefix = "adhkar-cloud-sync-v1:"
    const anonKey = typeof config.anonKey === "string" ? config.anonKey.trim() : ""
    const cloudStatus = document.getElementById("cloudSyncStatus")
    const authForm = document.getElementById("cloudAuthForm")
    const emailInput = document.getElementById("cloudEmail")
    const passwordInput = document.getElementById("cloudPassword")
    const uploadButton = document.getElementById("cloudUploadButton")
    const restoreButton = document.getElementById("cloudRestoreButton")
    const refreshButton = document.getElementById("cloudRefreshButton")
    const signOutButton = document.getElementById("cloudSignOutButton")
    const connectedLabel = document.getElementById("cloudConnectedLabel")
    const pushEnableButton = document.getElementById("enablePushButton")
    const pushDisableButton = document.getElementById("disablePushButton")
    const pushStatus = document.getElementById("pushStatus")
    const deleteCloudButton = document.getElementById("deleteCloudAccountButton")
    const deleteCloudDialog = document.getElementById("deleteCloudAccountDialog")
    const deleteCloudForm = document.getElementById("deleteCloudAccountForm")
    const deleteCloudEmail = document.getElementById("cloudDeleteConfirmEmail")
    const confirmCloudDelete = document.getElementById("confirmCloudAccountDelete")
    const deleteCloudStatus = document.getElementById("cloudDeleteStatus")
    const restoreDialog = document.getElementById("cloudRestoreDialog")
    const restorePreview = document.getElementById("cloudRestorePreview")
    const confirmRestoreButton = document.getElementById("confirmCloudRestore")
    const cancelRestoreButton = document.getElementById("cancelCloudRestore")
    const currentAccount = readCurrentAccount()
    let session = readSession()
    let remoteDashboard = null
    let pendingRestore = null
    let autoSyncQueue = Promise.resolve()

    const configUrl = validProjectUrl(config.url)
    const configured = Boolean(configUrl && anonKey)
    const publicVapidKey = typeof config.vapidPublicKey === "string"
        ? config.vapidPublicKey.trim()
        : ""

    if (!configured) {
        setStatus("المزامنة السحابية لسه محتاجة إعداد مشروع Supabase ومفتاحه العام.")
        if (authForm) authForm.hidden = true
        if (pushEnableButton) pushEnableButton.disabled = true
    } else {
        initializeCloudControls()
        if (session) void restoreExistingSession()
    }

    window.adhkarCloud = Object.freeze({
        onLocalDashboardSaved,
        updateReminderPreferences
    })
    if (configured) {
        window.addEventListener("online", () => {
            if (!session || !readSyncState()?.enabled) return
            try {
                onLocalDashboardSaved(readLocalDashboard())
            } catch (error) {
                console.error("تعذّرت إعادة المزامنة بعد رجوع الاتصال.", error)
                setStatus("رجع الاتصال، لكن بيانات الجهاز محتاجة مراجعة قبل المزامنة.", true)
            }
        })
    }

    function initializeCloudControls() {
        if (emailInput && currentAccount?.email) emailInput.value = currentAccount.email
        authForm?.addEventListener("submit", event => {
            event.preventDefault()
            void authenticate("signup")
        })
        document.getElementById("cloudSignInButton")?.addEventListener("click", () => {
            void authenticate("signin")
        })
        signOutButton?.addEventListener("click", signOut)
        uploadButton?.addEventListener("click", () => void uploadLocalDashboard())
        restoreButton?.addEventListener("click", () => void prepareCloudRestore())
        refreshButton?.addEventListener("click", () => void refreshRemoteDashboard())
        pushEnableButton?.addEventListener("click", () => void enablePush())
        pushDisableButton?.addEventListener("click", () => void disablePush())
        deleteCloudButton?.addEventListener("click", () => openCloudDeleteDialog())
        deleteCloudForm?.addEventListener("submit", event => {
            event.preventDefault()
            void deleteCloudAccount()
        })
        deleteCloudEmail?.addEventListener("input", updateCloudDeleteConfirmation)
        document.getElementById("cancelCloudAccountDelete")?.addEventListener("click", () => deleteCloudDialog?.close())
        deleteCloudDialog?.addEventListener("close", () => {
            if (deleteCloudEmail) deleteCloudEmail.value = ""
            if (deleteCloudStatus) deleteCloudStatus.textContent = ""
            updateCloudDeleteConfirmation()
        })
        confirmRestoreButton?.addEventListener("click", restoreCloudDashboard)
        cancelRestoreButton?.addEventListener("click", () => restoreDialog?.close())
        restoreDialog?.addEventListener("close", () => {
            pendingRestore = null
            if (restorePreview) restorePreview.textContent = ""
        })
        renderConnection()
    }

    async function authenticate(mode) {
        if (!configured) {
            setStatus("أضف رابط ومفتاح Supabase العام في ملف الإعدادات أولًا.", true)
            return
        }
        const email = normalizeEmail(emailInput?.value || "")
        const password = passwordInput?.value || ""
        if (!currentAccount?.email || email !== normalizeEmail(currentAccount.email)) {
            setStatus("استخدم نفس إيميل حسابك المحلي عشان تربط التقدم بالحساب الصحيح.", true)
            return
        }
        if (!email || password.length < 8) {
            setStatus("اكتب الإيميل وكلمة مرور من ٨ أحرف على الأقل.", true)
            return
        }

        setAuthButtonsDisabled(true)
        setStatus(mode === "signup" ? "بنجهّز حساب المزامنة..." : "بنتحقق من حساب المزامنة...")
        try {
            const endpoint = mode === "signup"
                ? `auth/v1/signup?redirect_to=${encodeURIComponent(new URL("account.html", window.location.href).href)}`
                : "auth/v1/token?grant_type=password"
            const result = await publicRequest(endpoint, {
                method: "POST",
                body: JSON.stringify({
                    email,
                    password,
                    ...(mode === "signup" ? { data: { display_name: currentAccount?.name || "" } } : {})
                })
            })
            const receivedSession = result.session || result
            if (!receivedSession.access_token || !receivedSession.refresh_token || !receivedSession.user?.id) {
                if (mode === "signup") {
                    if (passwordInput) passwordInput.value = ""
                    setStatus("اتعمل طلب الحساب. افتح رسالة تأكيد الإيميل، وبعدها ارجع وسجّل الدخول.")
                    return
                }
                throw new Error("Supabase ما رجّعش جلسة دخول صالحة.")
            }

            session = normalizeSession(receivedSession)
            localStorage.setItem(sessionKey, JSON.stringify(session))
            if (passwordInput) passwordInput.value = ""
            renderConnection()
            await refreshRemoteDashboard()
            await refreshPushState()
            setStatus(`اتصل حساب المزامنة ${session.user.email ? `(${session.user.email})` : ""}.`)
        } catch (error) {
            console.error("تعذّر الاتصال بحساب Supabase.", error)
            setStatus(error.message || "ما قدرناش نتصل بحساب المزامنة. راجع الإعدادات والاتصال.", true)
        } finally {
            setAuthButtonsDisabled(false)
        }
    }

    async function restoreExistingSession() {
        try {
            await getValidSession()
            renderConnection()
            await refreshRemoteDashboard()
            await refreshPushState()
        } catch (error) {
            console.error("تعذّر استعادة جلسة المزامنة.", error)
            setStatus("جلسة المزامنة محتاجة تسجيل دخول من جديد.", true)
        }
    }

    async function refreshRemoteDashboard() {
        if (!session) {
            setStatus("سجّل الدخول لحساب المزامنة الأول.", true)
            return
        }
        setStatus("بنراجع نسخة التقدم السحابية...")
        try {
            const userId = encodeURIComponent(session.user.id)
            const rows = await authenticatedRequest(
                `rest/v1/user_dashboards?select=payload,updated_at&user_id=eq.${userId}`
            )
            remoteDashboard = Array.isArray(rows) ? rows[0] || null : null
            renderConnection()
            if (!remoteDashboard) {
                setStatus("الحساب متصل، ولسه مفيش نسخة على السحابة. ارفع بيانات الجهاز ده للبدء.")
            } else {
                setStatus(`آخر نسخة سحابية: ${formatTimestamp(remoteDashboard.updated_at)}. اختار الرفع أو الاستعادة.`)
            }
        } catch (error) {
            console.error("تعذّر قراءة نسخة التقدم السحابية.", error)
            setStatus(error.message || "ما قدرناش نقرأ بيانات السحابة. بيانات الجهاز لسه محفوظة.", true)
        }
    }

    async function uploadLocalDashboard() {
        if (!session) return setStatus("سجّل الدخول لحساب المزامنة الأول.", true)
        setSyncButtonsDisabled(true)
        try {
            const dashboard = readLocalDashboard()
            await saveDashboardToCloud(dashboard, remoteDashboard?.updated_at || null)
            setStatus("اترفعت بيانات الجهاز للسحابة بأمان.")
        } catch (error) {
            console.error("تعذّر رفع بيانات الجهاز للسحابة.", error)
            setStatus(error.message || "ما قدرناش نرفع البيانات؛ النسخة المحلية لسه محفوظة.", true)
        } finally {
            setSyncButtonsDisabled(false)
        }
    }

    async function saveDashboardToCloud(dashboard, expectedUpdatedAt) {
        const safeDashboard = validateDashboard(dashboard)
        const result = await authenticatedRequest("rest/v1/rpc/save_user_dashboard", {
            method: "POST",
            body: JSON.stringify({
                p_payload: safeDashboard,
                p_expected_updated_at: expectedUpdatedAt
            })
        })
        const saved = Array.isArray(result) ? result[0] : result
        if (!saved?.saved) {
            await refreshRemoteDashboard()
            saveSyncState({ enabled: false, updatedAt: remoteDashboard?.updated_at || null })
            throw new Error("فيه نسخة أحدث على السحابة. راجعها قبل ما ترفع عشان ما تستبدلش تغييرات جهاز تاني.")
        }
        remoteDashboard = { payload: safeDashboard, updated_at: saved.updated_at }
        saveSyncState({ enabled: true, updatedAt: saved.updated_at })
        renderConnection()
        return saved.updated_at
    }

    async function prepareCloudRestore() {
        if (!session) return setStatus("سجّل الدخول لحساب المزامنة الأول.", true)
        try {
            if (!remoteDashboard) await refreshRemoteDashboard()
            if (!remoteDashboard) {
                setStatus("مفيش نسخة سحابية للاستعادة لحد دلوقتي.", true)
                return
            }
            const safeDashboard = validateDashboard(remoteDashboard.payload)
            pendingRestore = { dashboard: safeDashboard, updatedAt: remoteDashboard.updated_at }
            if (restorePreview) {
                const taskCount = new Intl.NumberFormat("ar-EG").format(safeDashboard.tasks.length)
                const dayCount = new Intl.NumberFormat("ar-EG").format(Object.keys(safeDashboard.days).length)
                restorePreview.textContent =
                    `النسخة من ${formatTimestamp(remoteDashboard.updated_at)}، وتشمل ${taskCount} مهمة و${dayCount} يومًا محفوظًا. تأكيد الاستعادة هيستبدل تقدم ومهام هذا الجهاز.`
            }
            restoreDialog?.showModal()
        } catch (error) {
            console.error("تعذّر تجهيز معاينة النسخة السحابية.", error)
            setStatus(error.message || "النسخة السحابية مش صالحة للاستعادة.", true)
        }
    }

    function restoreCloudDashboard() {
        if (!pendingRestore || !session) return
        try {
            const storageKey = currentDashboardStorageKey()
            localStorage.setItem(storageKey, JSON.stringify(pendingRestore.dashboard))
            saveSyncState({ enabled: true, updatedAt: pendingRestore.updatedAt })
            remoteDashboard = {
                payload: pendingRestore.dashboard,
                updated_at: pendingRestore.updatedAt
            }
            restoreDialog?.close()
            setStatus("اتستعادت النسخة السحابية على الجهاز. حدّث لوحة يومك عشان تظهر كل التغييرات.")
            renderConnection()
        } catch (error) {
            console.error("تعذّرت استعادة النسخة السحابية على الجهاز.", error)
            setStatus("ما قدرناش نحفظ النسخة على الجهاز. البيانات الحالية ما اتبدلتش.", true)
        }
    }

    function onLocalDashboardSaved(dashboard) {
        if (!configured || !session || !readSyncState()?.enabled) return
        autoSyncQueue = autoSyncQueue
            .then(() => saveDashboardToCloud(dashboard, readSyncState()?.updatedAt || null))
            .then(() => setStatus("اتحفظ تقدمك على الجهاز والسحابة."))
            .catch(error => {
                console.error("تعذّرت المزامنة التلقائية.", error)
                setStatus(error.message || "اتحفظ تقدمك على الجهاز، لكن المزامنة السحابية محتاجة مراجعة.", true)
            })
    }

    async function enablePush() {
        if (!session) return setPushStatus("سجّل الدخول لحساب المزامنة الأول.", true)
        if (!publicVapidKey) {
            return setPushStatus("إشعارات الخلفية محتاجة المفتاح العام VAPID بعد إعداد Supabase.", true)
        }
        if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
            return setPushStatus("المتصفح ده مش بيدعم إشعارات الويب. جرّب متصفحًا أحدث أو أضف الموقع للشاشة الرئيسية على iPhone.", true)
        }
        const reminders = readLocalReminderSettings()
        if (!reminders.enabled) {
            return setPushStatus("فعّل تذكيرات الصباح والمساء من لوحة يومك الأول.", true)
        }

        pushEnableButton.disabled = true
        try {
            let permission = Notification.permission
            if (permission === "default") permission = await Notification.requestPermission()
            if (permission !== "granted") {
                throw new Error(permission === "denied"
                    ? "إذن الإشعارات مرفوض من المتصفح. فعّله من إعدادات الموقع لو حبيت."
                    : "ما قدرناش نطلب إذن الإشعارات.")
            }
            const registration = await navigator.serviceWorker.ready
            let subscription = await registration.pushManager.getSubscription()
            if (!subscription) {
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: decodeBase64Url(publicVapidKey)
                })
            }
            await savePushSubscription(subscription, reminders)
            pushEnableButton.hidden = true
            if (pushDisableButton) pushDisableButton.hidden = false
            setPushStatus("اتفعّلت إشعارات الخلفية. مواعيدها بتتزامن مع إعدادات التذكير في لوحة يومك.")
        } catch (error) {
            console.error("تعذّر تفعيل إشعارات الخلفية.", error)
            setPushStatus(error.message || "ما قدرناش نفعّل إشعارات الخلفية.", true)
        } finally {
            pushEnableButton.disabled = false
        }
    }

    async function disablePush() {
        if (!session) return setPushStatus("سجّل الدخول لحساب المزامنة الأول.", true)
        pushDisableButton.disabled = true
        try {
            const registration = await navigator.serviceWorker.ready
            const subscription = await registration.pushManager.getSubscription()
            if (subscription) {
                await deletePushSubscription(subscription.endpoint)
                await subscription.unsubscribe()
            }

            function openCloudDeleteDialog() {
                if (!session || !deleteCloudDialog) return
                if (deleteCloudEmail) deleteCloudEmail.value = ""
                if (deleteCloudStatus) deleteCloudStatus.textContent = ""
                updateCloudDeleteConfirmation()
                deleteCloudDialog.showModal()
                deleteCloudEmail?.focus()
            }

            function updateCloudDeleteConfirmation() {
                if (!confirmCloudDelete || !deleteCloudEmail) return
                confirmCloudDelete.disabled =
                    !session || normalizeEmail(deleteCloudEmail.value) !== normalizeEmail(session.user.email || "")
            }

            async function deleteCloudAccount() {
                if (!session || confirmCloudDelete?.disabled) return
                confirmCloudDelete.disabled = true
                setCloudDeleteStatus("بنحذف حساب المزامنة وبياناته...")
                let result
                try {
                    result = await authenticatedRequest("functions/v1/delete-cloud-account", {
                        method: "POST",
                        body: "{}"
                    })
                    if (!result?.deleted) throw new Error("Supabase ما أكدش حذف حساب المزامنة.")
                } catch (error) {
                    console.error("تعذّر حذف حساب المزامنة.", error)
                    setCloudDeleteStatus(error.message || "ما قدرناش نحذف حساب المزامنة. ما غيّرناش بيانات الجهاز.", true)
                    confirmCloudDelete.disabled = false
                    return
                }

                const deletedUserId = session.user.id
                let warning = ""
                try {
                    const registration = await navigator.serviceWorker.getRegistration()
                    const subscription = await registration?.pushManager?.getSubscription()
                    if (subscription) await subscription.unsubscribe()
                } catch (error) {
                    console.error("اتحذف الحساب السحابي لكن تعذّر إلغاء اشتراك Push المحلي.", error)
                    warning = " اتلغت بيانات السحابة، لكن تعذّر إلغاء اشتراك الإشعارات المحلي."
                }
                try {
                    localStorage.removeItem(`${syncPrefix}${deletedUserId}`)
                    localStorage.removeItem(sessionKey)
                } catch (error) {
                    console.error("اتحذف الحساب السحابي لكن تعذّر مسح الجلسة المحلية.", error)
                    warning ||= " اتلغت بيانات السحابة، لكن امسح بيانات الموقع من المتصفح لإزالة جلسة المزامنة القديمة."
                }
                session = null
                remoteDashboard = null
                deleteCloudDialog?.close()
                renderConnection()
                if (pushEnableButton) pushEnableButton.hidden = false
                if (pushDisableButton) pushDisableButton.hidden = true
                setStatus(`اتحذف حساب المزامنة وبياناته السحابية. الحساب والبيانات المحلية لسه موجودة.${warning}`, Boolean(warning))
            }
            pushDisableButton.hidden = true
            if (pushEnableButton) pushEnableButton.hidden = false
            setPushStatus("اتوقفت إشعارات الخلفية على الجهاز ده.")
        } catch (error) {
            console.error("تعذّر إيقاف إشعارات الخلفية.", error)
            setPushStatus("ما قدرناش نوقف الإشعارات. جرّب تاني من نفس الجهاز.", true)
        } finally {
            pushDisableButton.disabled = false
        }
    }

    async function refreshPushState() {
        if (!pushEnableButton || !("serviceWorker" in navigator)) return
        try {
            const registration = await navigator.serviceWorker.getRegistration()
            const subscription = await registration?.pushManager?.getSubscription()
            const enabled = Boolean(subscription)
            if (subscription) await savePushSubscription(subscription, readLocalReminderSettings())
            pushEnableButton.hidden = enabled
            if (pushDisableButton) pushDisableButton.hidden = !enabled
        } catch (error) {
            console.error("تعذّر قراءة إعداد إشعارات الخلفية.", error)
            setPushStatus("ما قدرناش نقرأ حالة الإشعارات على الجهاز.", true)
        }
    }

    async function savePushSubscription(subscription, reminders) {
        const keys = subscription.toJSON().keys
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
        if (!keys?.p256dh || !keys.auth || !timezone) {
            throw new Error("المتصفح ما رجّعش بيانات اشتراك إشعارات صالحة.")
        }
        await authenticatedRequest(
            "rest/v1/push_subscriptions?on_conflict=user_id,endpoint",
            {
                method: "POST",
                headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
                body: JSON.stringify({
                    user_id: session.user.id,
                    endpoint: subscription.endpoint,
                    p256dh: keys.p256dh,
                    auth: keys.auth,
                    timezone,
                    morning_time: reminders.morningTime,
                    evening_time: reminders.eveningTime,
                    enabled: reminders.enabled
                })
            }
        )
    }

    async function deletePushSubscription(endpoint) {
        const url = new URL(`${configUrl}/rest/v1/push_subscriptions`)
        url.searchParams.set("user_id", `eq.${session.user.id}`)
        url.searchParams.set("endpoint", `eq.${endpoint}`)
        await authenticatedRequest(url.href.replace(configUrl + "/", ""), { method: "DELETE" })
    }

    async function updateReminderPreferences(reminders) {
        if (!configured || !session || !("serviceWorker" in navigator)) return
        try {
            const registration = await navigator.serviceWorker.getRegistration()
            const subscription = await registration?.pushManager?.getSubscription()
            if (subscription) await savePushSubscription(subscription, reminders)
        } catch (error) {
            console.error("تعذّر تحديث مواعيد إشعارات الخلفية.", error)
            setStatus("اتحفظت مواعيد التذكير على الجهاز، لكن ما قدرناش نحدّث إشعارات الخلفية.", true)
        }
    }

    async function publicRequest(path, options = {}) {
        const response = await fetch(`${configUrl}/${path}`, {
            ...options,
            headers: {
                apikey: anonKey,
                "content-type": "application/json",
                ...(options.headers || {})
            }
        })
        return readResponse(response)
    }

    async function authenticatedRequest(path, options = {}, canRetry = true) {
        const validSession = await getValidSession()
        const response = await fetch(`${configUrl}/${path}`, {
            ...options,
            headers: {
                apikey: anonKey,
                authorization: `Bearer ${validSession.access_token}`,
                "content-type": "application/json",
                ...(options.headers || {})
            }
        })
        if (response.status === 401 && canRetry && validSession.refresh_token) {
            await refreshSession(true)
            return authenticatedRequest(path, options, false)
        }
        return readResponse(response)
    }

    async function getValidSession() {
        if (!session?.access_token || !session.refresh_token) {
            throw new Error("سجّل الدخول لحساب المزامنة الأول.")
        }
        if (!currentAccount?.email ||
            normalizeEmail(session.user.email || "") !== normalizeEmail(currentAccount.email)) {
            throw new Error("جلسة السحابة لحساب مختلف. سجّل خروج واربط إيميل حسابك المحلي.")
        }
        if (session.expires_at > Math.floor(Date.now() / 1000) + 60) return session
        return refreshSession(false)
    }

    async function refreshSession(force) {
        if (!session?.refresh_token) throw new Error("سجّل الدخول لحساب المزامنة الأول.")
        if (!force && session.expires_at > Math.floor(Date.now() / 1000) + 60) return session
        const refreshed = await publicRequest("auth/v1/token?grant_type=refresh_token", {
            method: "POST",
            body: JSON.stringify({ refresh_token: session.refresh_token })
        })
        session = normalizeSession(refreshed)
        localStorage.setItem(sessionKey, JSON.stringify(session))
        return session
    }

    async function readResponse(response) {
        const text = await response.text()
        let body = null
        try {
            body = text ? JSON.parse(text) : null
        } catch {
            body = null
        }
        if (!response.ok) {
            const message = body?.msg || body?.message || body?.error_description || body?.error
            throw new Error(typeof message === "string" ? message : `طلب السحابة فشل (${response.status}).`)
        }
        return body
    }

    function renderConnection() {
        const connected = Boolean(session)
        if (connectedLabel) {
            connectedLabel.textContent = connected
                ? `متصل: ${session.user.email || currentAccount?.email || "حساب المزامنة"}`
                : "غير متصل"
        }
        if (authForm) authForm.hidden = connected
        if (signOutButton) signOutButton.hidden = !connected
        if (deleteCloudButton) deleteCloudButton.hidden = !connected
        if (uploadButton) uploadButton.disabled = !connected
        if (restoreButton) restoreButton.disabled = !connected || !remoteDashboard
        if (refreshButton) refreshButton.disabled = !connected
    }

    async function signOut() {
        let warning = ""
        try {
            if (session) {
                if ("serviceWorker" in navigator) {
                    const registration = await navigator.serviceWorker.getRegistration()
                    const subscription = await registration?.pushManager?.getSubscription()
                    if (subscription) {
                        try {
                            await deletePushSubscription(subscription.endpoint)
                        } catch (error) {
                            console.error("تعذّر حذف اشتراك Push من Supabase.", error)
                            warning = "تعذّر حذف تسجيل الإشعارات من Supabase؛ أوقف إذن الموقع من إعدادات المتصفح لو استمرت."
                        }
                        try {
                            await subscription.unsubscribe()
                        } catch (error) {
                            console.error("تعذّر إلغاء اشتراك Push في المتصفح.", error)
                            warning = "تعذّر إلغاء اشتراك الإشعارات من المتصفح."
                        }
                    }
                }
                try {
                    await authenticatedRequest("auth/v1/logout", { method: "POST" })
                } catch (error) {
                    console.error("تعذّر إنهاء جلسة Supabase على الخادم.", error)
                    warning ||= "تعذّر الاتصال بخادم Supabase لإنهاء الجلسة؛ أزلنا الجلسة من هذا الجهاز فقط."
                }
            }
        } catch (error) {
            console.error("تعذّر إنهاء جلسة Supabase على الخادم.", error)
            warning ||= "حصل خطأ أثناء إيقاف إشعارات الجهاز."
        }
        session = null
        remoteDashboard = null
        localStorage.removeItem(sessionKey)
        renderConnection()
        setStatus(warning || "اتسجل الخروج من المزامنة السحابية. بيانات الجهاز ما زالت محفوظة.", Boolean(warning))
        if (pushEnableButton) pushEnableButton.hidden = false
        if (pushDisableButton) pushDisableButton.hidden = true
        if (pushStatus) setPushStatus("اتوقفت إشعارات الخلفية على الجهاز ده.")
    }

    function readLocalDashboard() {
        const stored = localStorage.getItem(currentDashboardStorageKey())
        if (!stored) return { days: {}, tasks: [] }
        return validateDashboard(JSON.parse(stored))
    }

    function validateDashboard(value) {
        if (!value || typeof value !== "object" || Array.isArray(value) ||
            !value.days || typeof value.days !== "object" || Array.isArray(value.days) ||
            Object.keys(value.days).length > 400 ||
            !Array.isArray(value.tasks) || value.tasks.length > 10000) {
            throw new Error("بيانات التقدم غير صالحة أو أكبر من الحد المسموح.")
        }
        const days = {}
        for (const [date, stats] of Object.entries(value.days)) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !stats || typeof stats !== "object" ||
                Array.isArray(stats) || !Number.isSafeInteger(stats.dhikr) || stats.dhikr < 0 ||
                !Number.isSafeInteger(stats.pages) || stats.pages < 0 ||
                !Array.isArray(stats.prayed) ||
                stats.prayed.some(prayer => !["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].includes(prayer)) ||
                (stats.challengeDone !== undefined && typeof stats.challengeDone !== "boolean")) {
                throw new Error("فيه سجل يومي غير صالح في بيانات التقدم.")
            }
            days[date] = {
                dhikr: stats.dhikr,
                pages: stats.pages,
                prayed: [...new Set(stats.prayed)],
                challengeDone: stats.challengeDone === true
            }
        }
        const seen = new Set()
        const tasks = value.tasks.map(task => {
            if (!task || typeof task !== "object" || typeof task.id !== "string" ||
                !task.id || task.id.length > 150 || typeof task.text !== "string" ||
                !task.text.trim() || task.text.length > 80 || typeof task.completedOn !== "string" ||
                (task.completedOn && !/^\d{4}-\d{2}-\d{2}$/.test(task.completedOn)) ||
                seen.has(task.id)) {
                throw new Error("فيه مهمة غير صالحة في بيانات التقدم.")
            }
            seen.add(task.id)
            return { id: task.id, text: task.text, completedOn: task.completedOn }
        })
        const dashboard = { days, tasks }
        if (value.reminders !== undefined) {
            const reminders = value.reminders
            if (!reminders || typeof reminders !== "object" ||
                typeof reminders.enabled !== "boolean" ||
                !isValidTime(reminders.morningTime) || !isValidTime(reminders.eveningTime)) {
                throw new Error("إعدادات التذكير في بيانات التقدم غير صالحة.")
            }
            dashboard.reminders = {
                enabled: reminders.enabled,
                morningTime: reminders.morningTime,
                eveningTime: reminders.eveningTime
            }
        }
        if (new TextEncoder().encode(JSON.stringify(dashboard)).length > 1048576) {
            throw new Error("بيانات التقدم أكبر من ١ ميجابايت.")
        }
        return dashboard
    }

    function readLocalReminderSettings() {
        try {
            const dashboard = JSON.parse(localStorage.getItem(currentDashboardStorageKey()) || "{}")
            return dashboard.reminders || { enabled: false, morningTime: "05:00", eveningTime: "21:00" }
        } catch (error) {
            console.error("تعذّر قراءة تفضيلات التذكير المحلية.", error)
            throw new Error("مش قادرين نقرأ تفضيلات التذكير على الجهاز؛ ما غيّرناش إعداد الإشعارات.")
        }
    }

    function currentDashboardStorageKey() {
        if (!currentAccount) throw new Error("افتح حسابك المحلي قبل مزامنة التقدم.")
        const identity = typeof currentAccount.email === "string" && currentAccount.email
            ? currentAccount.email
            : currentAccount.name
        return `adhkar-dashboard-v1:${identity}`
    }

    function readCurrentAccount() {
        try {
            const account = JSON.parse(localStorage.getItem("currentUser") || "null")
            return account && typeof account === "object" && typeof account.name === "string"
                ? account
                : null
        } catch (error) {
            console.error("تعذّر قراءة الحساب المحلي لتهيئة المزامنة.", error)
            return null
        }
    }

    function readSession() {
        try {
            const value = JSON.parse(localStorage.getItem(sessionKey) || "null")
            if (!value || typeof value.access_token !== "string" ||
                typeof value.refresh_token !== "string" || !value.user?.id) return null
            return value
        } catch (error) {
            console.error("جلسة المزامنة المحفوظة غير صالحة.", error)
            return null
        }
    }

    function normalizeSession(value) {
        const expiresIn = Number(value.expires_in) || 3600
        return {
            access_token: value.access_token,
            refresh_token: value.refresh_token,
            expires_at: Number(value.expires_at) || Math.floor(Date.now() / 1000) + expiresIn,
            user: {
                id: value.user.id,
                email: typeof value.user.email === "string" ? value.user.email : ""
            }
        }
    }

    function readSyncState() {
        if (!session) return null
        try {
            return JSON.parse(localStorage.getItem(`${syncPrefix}${session.user.id}`) || "null")
        } catch (error) {
            console.error("حالة المزامنة المحلية غير صالحة.", error)
            return null
        }
    }

    function saveSyncState(value) {
        localStorage.setItem(`${syncPrefix}${session.user.id}`, JSON.stringify(value))
    }

    function setAuthButtonsDisabled(disabled) {
        if (authForm) authForm.querySelectorAll("button").forEach(button => { button.disabled = disabled })
        const signIn = document.getElementById("cloudSignInButton")
        if (signIn) signIn.disabled = disabled
    }

    function setSyncButtonsDisabled(disabled) {
        if (uploadButton) uploadButton.disabled = disabled || !session
        if (restoreButton) restoreButton.disabled = disabled || !session || !remoteDashboard
        if (refreshButton) refreshButton.disabled = disabled || !session
    }

    function setStatus(message, isError = false) {
        const statusElement = cloudStatus || document.getElementById("dashboardStorageStatus")
        if (!statusElement) return
        if (!cloudStatus) statusElement.classList.add("is-cloud-status")
        statusElement.textContent = message
        statusElement.classList.toggle("is-error", isError)
    }

    function setPushStatus(message, isError = false) {
        if (!pushStatus) return
        pushStatus.textContent = message
        pushStatus.classList.toggle("is-error", isError)
    }

    function setCloudDeleteStatus(message, isError = false) {
        if (!deleteCloudStatus) return
        deleteCloudStatus.textContent = message
        deleteCloudStatus.classList.toggle("is-error", isError)
    }

    function normalizeEmail(email) {
        return email.trim().toLowerCase()
    }

    function validProjectUrl(value) {
        if (typeof value !== "string" || !value.trim()) return ""
        try {
            const url = new URL(value.trim())
            if (url.protocol !== "https:" && url.hostname !== "localhost") return ""
            return url.origin
        } catch {
            return ""
        }
    }

    function formatTimestamp(value) {
        const date = new Date(value)
        return Number.isFinite(date.getTime())
            ? new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" }).format(date)
            : "وقت غير معروف"
    }

    function isValidTime(value) {
        return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
    }

    function decodeBase64Url(value) {
        const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")
        return Uint8Array.from(atob(padded), character => character.charCodeAt(0))
    }
})()
