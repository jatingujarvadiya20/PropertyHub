import { Component } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { Button } from '../ui/Primitives';

/** Prevents a single render error from leaving a completely blank page. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('PropertyHub could not render this view:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center bg-navy-50 px-6 py-12">
        <div className="max-w-md text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-navy-900">Something interrupted this page</h1>
          <p className="mt-2 text-sm text-navy-500">
            Your data is safe. Reload the page to continue, or go back to the homepage.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button icon={RefreshCw} onClick={() => window.location.reload()}>Reload page</Button>
            <Button variant="outline" to="/" icon={Home}>Back to home</Button>
          </div>
        </div>
      </div>
    );
  }
}
