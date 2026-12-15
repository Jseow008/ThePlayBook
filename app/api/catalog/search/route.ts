import { NextRequest, NextResponse } from "next/server";
import { apiError, getRequestId, logApiError } from "@/lib/server/api";
import { CatalogSearchError } from "@/lib/server/catalog-search";
import { PublicCatalogSearchError, readPublicCatalogSearchParams, searchPublicCatalog } from "@/lib/server/public-catalog-search";
import { rateLimitFailureResponse } from "@/lib/server/rate-limit";

export async function GET(request: NextRequest) {
    const requestId = getRequestId();
    try {
        const result = await searchPublicCatalog(readPublicCatalogSearchParams(request.nextUrl.searchParams), request, "/api/catalog/search");
        return NextResponse.json(result);
    } catch (error) {
        if (error instanceof PublicCatalogSearchError) {
            if (error.code === "INPUT_INVALID") return apiError("VALIDATION_ERROR", error.message, 400, requestId);
            return rateLimitFailureResponse({
                success: false,
                retryAfterMs: error.retryAfterMs,
                unavailable: error.code === "RATE_LIMIT_UNAVAILABLE",
            }, error.message);
        }
        if (error instanceof CatalogSearchError && error.code === "CURSOR_INVALID") {
            return apiError("VALIDATION_ERROR", error.message, 400, requestId, { search_error: error.code });
        }
        const failureRequestId = error instanceof CatalogSearchError && error.requestId ? error.requestId : requestId;
        if (!(error instanceof CatalogSearchError && error.requestId)) {
            logApiError({ requestId: failureRequestId, route: "GET /api/catalog/search", message: "Catalog search failed", error });
        }
        return apiError("INTERNAL_ERROR", "Catalog search is temporarily unavailable. Please try again.", 503, failureRequestId);
    }
}
