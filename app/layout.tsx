import './globals.css'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Chat with a Book',
  description: 'Interact with your books using AI',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
