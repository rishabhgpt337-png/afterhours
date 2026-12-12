export function feeBreakdown(pricePaise: number, commissionBps: number, gatewayBps: number) {
  const commission = Math.round((pricePaise * commissionBps) / 10000)
  const gatewayFee = Math.round((pricePaise * gatewayBps) / 10000)
  return {
    commission,
    gatewayFee,
    amount: pricePaise + gatewayFee,
    hostNet: Math.max(0, pricePaise - commission),
  }
}

export function calculateOrderAmounts(params: {
  unitPricePaise: number
  quantity: number
  discountPaise: number
  commissionBps: number
  gatewayFeeBps: number
}) {
  const subtotalPaise = Math.max(0, Math.round(params.unitPricePaise * params.quantity))
  const clampedDiscount = Math.min(subtotalPaise, Math.max(0, Math.round(params.discountPaise)))
  const netTicketPaise = subtotalPaise - clampedDiscount
  const platformFeePaise = Math.round((netTicketPaise * params.commissionBps) / 10000)
  const gatewayFeePaise =
    netTicketPaise > 0 ? Math.round((netTicketPaise * params.gatewayFeeBps) / 10000) : 0
  const totalPaise = netTicketPaise > 0 ? netTicketPaise + gatewayFeePaise : 0
  const organizerNetPaise = Math.max(0, netTicketPaise - platformFeePaise)

  return {
    subtotalPaise,
    discountPaise: clampedDiscount,
    netTicketPaise,
    platformFeePaise,
    gatewayFeePaise,
    totalPaise,
    organizerNetPaise,
  }
}
