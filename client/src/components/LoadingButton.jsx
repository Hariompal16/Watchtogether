export default function LoadingButton({ loading = false, children, ...props }) {
  return (
    <button {...props} disabled={loading || props.disabled}>
      {loading && <span className="button-spinner" aria-hidden="true" />}
      {loading ? "Loading..." : children}
    </button>
  );
}
