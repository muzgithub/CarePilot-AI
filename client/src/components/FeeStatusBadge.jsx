export default function FeeStatusBadge({ status, paid }) {
  if (paid || status === 'paid') {
    return <span className="cp-badge cp-badge-teal text-[0.65rem]">Paid</span>
  }
  if (status === 'failed') {
    return <span className="cp-badge cp-badge-rose text-[0.65rem]">Failed</span>
  }
  if (status === 'pending') {
    return <span className="cp-badge cp-badge-amber text-[0.65rem]">Fee pending</span>
  }
  return null
}
