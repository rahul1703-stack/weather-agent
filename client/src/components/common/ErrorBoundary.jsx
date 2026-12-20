import { Component } from 'react';
import { LuRotateCcw, LuTriangleAlert } from 'react-icons/lu';
import LiquidGlass from '../ui/LiquidGlass';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error(`[${this.props.name || 'Component'}] Error:`, error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8} className={this.props.className || ''}>
          <div className="desk-panel p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <LuTriangleAlert size={18} style={{ color: 'var(--accent-red)' }} className="shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                {this.props.name || 'Section'} failed to render
              </div>
              <div className="text-xs truncate" style={{ color: 'var(--text-tertiary)' }}>
                {this.state.error?.message || 'Unexpected display error'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, error: null })}
            className="topnav-btn text-xs shrink-0"
            style={{ backgroundColor: 'var(--pill-bg)', borderColor: 'var(--border-hairline)' }}
          >
            <LuRotateCcw size={13} />
            <span>Retry</span>
          </button>
          </div>
        </LiquidGlass>
      );
    }
    return this.props.children;
  }
}
