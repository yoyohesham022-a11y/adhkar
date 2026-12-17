Deno.serve(async request => {
    if (request.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders })
    }
    if (request.method !== "POST") {
        return jsonResponse({ error: "Method not allowed." }, 405)
    }

    const projectUrl = Deno.env.get("SUPABASE_URL")
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    const authorization = request.headers.get("authorization")
    if (!projectUrl || !serviceKey || !authorization?.startsWith("Bearer ")) {
        return jsonResponse({ error: "Account deletion is not configured." }, 503)
    }

    try {
        const userResponse = await fetch(`${projectUrl}/auth/v1/user`, {
            headers: {
                apikey: serviceKey,
                authorization
            }
        })
        if (!userResponse.ok) {
            return jsonResponse({ error: "Authentication is required." }, 401)
        }
        const user = await userResponse.json()
        if (typeof user.id !== "string") {
            return jsonResponse({ error: "Authenticated user could not be verified." }, 401)
        }

        const deletionResponse = await fetch(
            `${projectUrl}/auth/v1/admin/users/${encodeURIComponent(user.id)}`,
            {
                method: "DELETE",
                headers: {
                    apikey: serviceKey,
                    authorization: `Bearer ${serviceKey}`
                }
            }
        )
        if (!deletionResponse.ok) {
            console.error(`Supabase account deletion returned ${deletionResponse.status}.`)
            return jsonResponse({ error: "Supabase could not delete the cloud account." }, 502)
        }
        return jsonResponse({ deleted: true })
    } catch (error) {
        console.error("Supabase account deletion failed.", error)
        return jsonResponse({ error: "Cloud account deletion failed." }, 500)
    }
})

const corsHeaders = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    "content-type": "application/json; charset=utf-8"
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
    return Response.json(body, { status, headers: corsHeaders })
}
