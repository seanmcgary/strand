import type { Meta, StoryObj } from "@storybook/react"
import { ThemeMenu } from "@/components/themeMenu"

const meta = { title: "App/ThemeMenu", component: ThemeMenu } satisfies Meta<typeof ThemeMenu>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
