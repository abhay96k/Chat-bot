# DEMONSTRATION SCRIPT (3–5 MINUTES)

1. **Introduction:** “Good morning. My project is AI Farmer Assistant – An Intelligent Agricultural Chatbot Using OpenAI API. It helps farmers ask questions about crops and farming in English or Kannada.”
2. **Show interface:** Open `http://127.0.0.1:5000`. Point out suggested questions, chat area, microphone and clear-chat button.
3. **English test:** Ask “How should I prepare the soil before sowing paddy?” Explain that JavaScript sends the message to Flask, which calls OpenAI and displays the answer.
4. **Kannada test:** Ask “ಭತ್ತದ ಬೆಳೆಗೆ ನೀರಿನ ನಿರ್ವಹಣೆ ಹೇಗೆ ಮಾಡಬೇಕು?” Show the response in Kannada.
5. **Voice test:** Click the microphone, grant permission and speak a short Kannada question. If unsupported on the demo device, explain the browser dependency and type the question.
6. **History test:** Refresh the page to show saved messages. Click Clear chat, then New conversation.
7. **Architecture and conclusion:** Explain Browser → Flask → OpenAI API → Flask → Browser, with SQLite storing messages. State that critical agricultural decisions should be checked with local experts.
