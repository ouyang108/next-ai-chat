import { Chat } from "@/components/chat";
import { CustomChatRuntimeProvider } from "@/lib/custom-chat-runtime";

export default function Home() {
  return (
    <CustomChatRuntimeProvider>
      <Chat />
    </CustomChatRuntimeProvider>
  );
}
