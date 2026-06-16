import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import twilio from 'npm:twilio'

// CORS Headers for browser requests
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight request
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { phone, otp } = await req.json()

    // Ensure environment variables are set in your Supabase project settings
    const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID')
    const authToken = Deno.env.get('TWILIO_AUTH_TOKEN')
    const twilioPhone = Deno.env.get('TWILIO_PHONE_NUMBER')

    if (!accountSid || !authToken || !twilioPhone) {
      throw new Error('Twilio credentials not configured correctly in environment variables.')
    }

    const client = twilio(accountSid, authToken)

    const message = await client.messages.create({
      body: `Your Omni verification code is: ${otp}`,
      from: twilioPhone,
      to: phone,
    })

    return new Response(
      JSON.stringify({ success: true, messageSid: message.sid }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    )
  }
})
