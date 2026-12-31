import { lazy, Suspense, type ComponentType } from "react";
export default function dynamic<P extends object>(load: () => Promise<{default: ComponentType<P>}>, options: {loading: ComponentType}) {
  const Component = lazy(load);
  return function Dynamic(props: P) {
    const Loading = options.loading;
    return <Suspense fallback={<Loading />}><Component {...props} /></Suspense>;
  };
}
