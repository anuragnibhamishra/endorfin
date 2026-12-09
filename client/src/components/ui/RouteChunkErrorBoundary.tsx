import { Component, type ErrorInfo, type ReactNode } from 'react';
import * as Sentry from '@sentry/react';
import { Button } from './Button';
import { Card } from './Card';

interface RouteChunkErrorBoundaryProps {
  children: ReactNode;
  resetKey: string;
}

interface RouteChunkErrorBoundaryState {
  error: Error | null;
  resetKey: string;
}

function isOfflineChunkFailure(error: Error): boolean {
  return (
    !navigator.onLine &&
    /failed to fetch dynamically imported module|importing a module script failed|failed to load module script|loading chunk .* failed/i.test(
      error.message,
    )
  );
}

export class RouteChunkErrorBoundary extends Component<RouteChunkErrorBoundaryProps, RouteChunkErrorBoundaryState> {
  constructor(props: RouteChunkErrorBoundaryProps) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromProps(
    props: RouteChunkErrorBoundaryProps,
    state: RouteChunkErrorBoundaryState,
  ): Partial<RouteChunkErrorBoundaryState> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(error: Error): Partial<RouteChunkErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    Sentry.captureException(error, {
      contexts: { react: { componentStack: errorInfo.componentStack } },
    });
  }

  render() {
    if (!this.state.error) return this.props.children;

    const unavailableOffline = isOfflineChunkFailure(this.state.error);
    return (
      <div role="alert">
        <Card className="p-6">
          {unavailableOffline ? (
            <>
              <p className="text-sm">This page isn&apos;t available offline yet, reconnect to open it</p>
              <Button className="mt-4" variant="primary" onClick={() => window.location.reload()}>
                Reload after reconnecting
              </Button>
            </>
          ) : (
            <>
              <h1 className="font-semibold">Could not load this page</h1>
              <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">Try reloading the page to open it.</p>
              <Button className="mt-4" variant="primary" onClick={() => window.location.reload()}>
                Reload
              </Button>
            </>
          )}
        </Card>
      </div>
    );
  }
}
