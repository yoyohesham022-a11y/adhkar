import webpush from "npm:web-push@3.6.7"

Deno.serve(async request => {
    if (request.method !== "POST") {
        return new Response("Method not allowed.", { status: 405 })
    }

    const projectUrl = Deno.env.get("SUPABASE_URL")
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    const cronSecret = Deno.env.get("CRON_SECRET")
    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY")
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY")
    const vapidSubject = Deno.env.get("VAPID_SUBJECT")

    if (!projectUrl || !serviceKey || !cronSecret || !vapidPublicKey ||
        !vapidPrivateKey || !vapidSubject) {
        console.error("Reminder function configuration is incomplete.")
        return Response.json({ error: "Reminder service is not configured." }, { status: 503 })
    }
    if (!secretsMatch(request.headers.get("authorization") || "", `Bearer ${cronSecret}`)) {
        return Response.json({ error: "Unauthorized." }, { status: 401 })
    }

    try {
        webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)
        const dueReminders = await callDatabase(projectUrl, serviceKey, "claim_due_push_reminders", {})
        let sent = 0
        let failed = 0

        for (const reminder of dueReminders) {
            try {
                if (!isAllowedPushEndpoint(reminder.endpoint)) {
                    await callDatabase(projectUrl, serviceKey, "mark_push_delivery", {
                        p_subscription_id: reminder.subscription_id,
                        p_scheduled_date: reminder.scheduled_date,
                        p_kind: reminder.kind,
                        p_status: "failed",
                        p_error: "Unsupported push service endpoint."
                    })
                    failed += 1
                    continue
                }
                await webpush.sendNotification({
                    endpoint: reminder.endpoint,
                    keys: { p256dh: reminder.p256dh, auth: reminder.auth }
                }, JSON.stringify({
                    title: reminder.kind === "morning" ? "وقت أذكار الصباح" : "وقت أذكار المساء",
                    body: reminder.kind === "morning"
                        ? "ابدأ يومك بذكر الله، ولو بدقيقة هدوء."
                        : "خد لحظة هدوء واختم يومك بذكر الله.",
                    url: "HTML/user.html",
                    tag: `adhkar-${reminder.kind}-${reminder.scheduled_date}`
                }), { TTL: 3600 })

                await callDatabase(projectUrl, serviceKey, "mark_push_delivery", {
                    p_subscription_id: reminder.subscription_id,
                    p_scheduled_date: reminder.scheduled_date,
                    p_kind: reminder.kind,
                    p_status: "sent",
                    p_error: null
                })
                sent += 1
            } catch (error) {
                const statusCode = Number((error as { statusCode?: number })?.statusCode)
                if (statusCode === 404 || statusCode === 410) {
                    await deleteSubscription(projectUrl, serviceKey, reminder.subscription_id)
                } else {
                    console.error("Could not deliver a scheduled reminder.", error)
                }
                await callDatabase(projectUrl, serviceKey, "mark_push_delivery", {
                    p_subscription_id: reminder.subscription_id,
                    p_scheduled_date: reminder.scheduled_date,
                    p_kind: reminder.kind,
                    p_status: "failed",
                    p_error: error instanceof Error ? error.message : "Push delivery failed."
                })
                failed += 1
            }
        }

        return Response.json({ processed: dueReminders.length, sent, failed })
    } catch (error) {
        console.error("Scheduled reminder run failed.", error)
        return Response.json({ error: "Scheduled reminder run failed." }, { status: 500 })
    }
})

function isAllowedPushEndpoint(value: string) {
    try {
        const endpoint = new URL(value)
        const host = endpoint.hostname.toLowerCase()
        const allowedHost = host === "fcm.googleapis.com" ||
            host === "web.push.apple.com" ||
            host === "push.services.mozilla.com" ||
            host.endsWith(".push.services.mozilla.com") ||
            host === "notify.windows.com" ||
            host.endsWith(".notify.windows.com")
        return endpoint.protocol === "https:" &&
            !endpoint.username &&
            !endpoint.password &&
            (!endpoint.port || endpoint.port === "443") &&
            allowedHost
    } catch {
        return false
    }
}

async function callDatabase(
    projectUrl: string,
    serviceKey: string,
    functionName: string,
    payload: Record<string, unknown>
) {
    const response = await fetch(`${projectUrl}/rest/v1/rpc/${functionName}`, {
        method: "POST",
        headers: {
            apikey: serviceKey,
            authorization: `Bearer ${serviceKey}`,
            "content-type": "application/json"
        },
        body: JSON.stringify(payload)
    })
    if (!response.ok) {
        throw new Error(`Database function ${functionName} returned ${response.status}.`)
    }
    return response.json()
}

async function deleteSubscription(projectUrl: string, serviceKey: string, subscriptionId: number) {
    const url = new URL("/rest/v1/push_subscriptions", projectUrl)
    url.searchParams.set("id", `eq.${subscriptionId}`)
    const response = await fetch(url, {
        method: "DELETE",
        headers: {
            apikey: serviceKey,
            authorization: `Bearer ${serviceKey}`
        }
    })
    if (!response.ok) {
        throw new Error(`Could not remove expired subscription (${response.status}).`)
    }
}

function secretsMatch(actual: string, expected: string) {
    const encoder = new TextEncoder()
    const left = encoder.encode(actual)
    const right = encoder.encode(expected)
    let difference = left.length ^ right.length
    const length = Math.max(left.length, right.length)
    for (let index = 0; index < length; index += 1) {
        difference |= (left[index] || 0) ^ (right[index] || 0)
    }
    return difference === 0
}
