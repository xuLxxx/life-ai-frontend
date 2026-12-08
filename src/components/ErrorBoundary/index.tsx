import { Button, Card, Result } from 'antd';
import { Component, type ErrorInfo, Fragment, type ReactNode } from 'react';
import {
  getOnlineSnapshot,
  subscribeOnlineStatus,
} from '@/hooks/useOnlineStatus';

function HomeLinkButton() {
  // 错误边界回退 UI 不使用 Link/useModel 等 Umi 上下文依赖，
  // 避免在 Provider 不可用时二次崩溃。
  return (
    <Button type="primary" onClick={() => window.location.assign('/')}>
      返回首页
    </Button>
  );
}

function isChunkLoadError(error: Error): boolean {
  return (
    error.name === 'ChunkLoadError' ||
    /(?:loading|failed to load) (?:css )?chunk/i.test(error.message) ||
    /Failed to fetch dynamically imported module/i.test(error.message)
  );
}

function getSubTitleText(isChunkError: boolean, isOffline: boolean): string {
  if (!isChunkError) return '抱歉，页面遇到了一些问题，请刷新页面或返回首页。';
  return isOffline
    ? '网络连接已断开，请检查网络后重新加载。'
    : '页面资源加载失败，请重新加载重试。';
}

function renderErrorFallback(
  error: Error,
  isOnline: boolean,
  onRetry: () => void,
  onReload: () => void,
) {
  const isOffline = !isOnline;
  const isChunkError = isChunkLoadError(error);

  return (
    <Card variant="borderless" className="m-6">
      <Result
        status="error"
        title={isChunkError ? '页面加载失败' : '页面出现错误'}
        subTitle={getSubTitleText(isChunkError, isOffline)}
        extra={[
          isChunkError && (
            <Button type="primary" key="retry" onClick={onRetry}>
              重试
            </Button>
          ),
          <Button
            type={isChunkError ? 'default' : 'primary'}
            key="reload"
            onClick={onReload}
          >
            刷新页面
          </Button>,
          <HomeLinkButton key="home" />,
        ].filter(Boolean)}
      />
    </Card>
  );
}

function renderStatusFallback(status: '403' | '404') {
  const isForbidden = status === '403';
  return (
    <Card variant="borderless" className="m-6">
      <Result
        status={status}
        title={isForbidden ? '没有访问权限' : '页面不存在'}
        subTitle={
          isForbidden
            ? '抱歉，当前账号无权访问此页面。'
            : '抱歉，您访问的页面不存在或已被移除。'
        }
        extra={[
          <Button key="back" onClick={() => window.history.back()}>
            返回上一页
          </Button>,
          <HomeLinkButton key="home" />,
        ]}
      />
    </Card>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  isOnline: boolean;
  retryCount: number;
}

export default class ErrorBoundary extends Component<
  { children?: ReactNode; status?: '403' | '404' },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  private unsubscribeOnlineStatus?: () => void;

  componentDidMount() {
    this.unsubscribeOnlineStatus = subscribeOnlineStatus(
      this.handleOnlineStatusChange,
    );
  }

  componentWillUnmount() {
    this.unsubscribeOnlineStatus?.();
  }

  handleOnlineStatusChange = () => {
    const isOnline = getOnlineSnapshot();
    this.setState({ isOnline });
    if (
      isOnline &&
      this.state.hasError &&
      this.state.error &&
      isChunkLoadError(this.state.error)
    ) {
      window.location.reload();
    }
  };

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  handleRetry = () => {
    // Incrementing retryCount changes the key on the children fragment,
    // forcing React to unmount and remount all lazy components.
    // This causes React.lazy to re-execute import() for the failed chunk.
    this.setState((prev) => ({
      hasError: false,
      error: null,
      retryCount: prev.retryCount + 1,
    }));
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.props.status) {
      return renderStatusFallback(this.props.status);
    }
    if (!this.state.hasError || !this.state.error) {
      return (
        <Fragment key={this.state.retryCount}>{this.props.children}</Fragment>
      );
    }
    return renderErrorFallback(
      this.state.error,
      this.state.isOnline,
      this.handleRetry,
      this.handleReload,
    );
  }
}
