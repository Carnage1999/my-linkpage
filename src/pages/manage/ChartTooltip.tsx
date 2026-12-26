interface TooltipItem {
  name?: string
  value?: number | string
}

export function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: readonly TooltipItem[]
  label?: string | number
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="manage-tooltip">
      {label != null ? <p>{String(label)}</p> : null}
      {payload.map((item) => (
        <p key={String(item.name)}>
          {item.name}: {item.value}
        </p>
      ))}
    </div>
  )
}
