import { AppError, handleRazorpayWebhook } from '@/lib/payments'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const rawBody = await req.text()
    const signature = req.headers.get('x-razorpay-signature') || ''
    const result = await handleRazorpayWebhook(rawBody, signature)

    if (typeof result.body === 'string') {
      return new Response(result.body, { status: result.status })
    }
    return Response.json(result.body, { status: result.status })
  } catch (error) {
    if (error instanceof AppError) {
      return new Response(error.message, { status: error.status })
    }
    console.error('POST /api/webhook error:', error)
    return new Response('Webhook processing failed', { status: 500 })
  }
}
