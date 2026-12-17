"use client";

import { useEffect } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import * as Sentry from "@sentry/nextjs";

interface ErrorProps {
    error: Error & { digest?: string };
    reset: () => void;
}

export default function GlobalError({ error, reset }: ErrorProps) {
    useEffect(() => {
        console.error("[GlobalError]", error);
        Sentry.withScope((scope) => {
            scope.setTag("boundary", "global-error-boundary");
            scope.setContext("global_error_boundary", {
                digest: error.digest ?? null,
                pathname: window.location.pathname,
                href: window.location.href,
            });
            Sentry.captureException(error);
        });
    }, [error]);

    return (
        <html lang="en" className="dark">
            <body className="app-shell min-h-screen bg-background text-foreground flex items-center justify-center p-6 font-sans antialiased">
                <div className="app-message max-w-md w-full text-center space-y-6">
                    <div className="inline-flex items-center justify-center p-4 bg-destructive/10 rounded-full">
                        <AlertCircle className="size-10 text-destructive" />
                    </div>

                    <div role="alert" className="space-y-2">
                        <h1 className="text-2xl font-bold tracking-tight">Something went wrong critically</h1>
                        <p className="text-muted-foreground text-sm leading-relaxed">
                            An unexpected system error occurred at the root layout. Try refreshing the page.
                        </p>
                        {error.digest && (
                            <p className="text-xs text-muted-foreground font-mono">
                                Error ID: {error.digest}
                            </p>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                        <button
                            onClick={reset}
                            className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
                        >
                            <RotateCcw className="size-4" />
                            Try again
                        </button>
                    </div>
                </div>
            </body>
        </html>
    );
}
