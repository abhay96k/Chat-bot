# PROJECT REPORT
## AI FARMER ASSISTANT – AN INTELLIGENT AGRICULTURAL CHATBOT USING OPENAI API

**Institution:** Angadi Institute of Technology and Management, Belagavi  
**Department:** Computer Science & Engineering  
**Subject:** Artificial Intelligence (BCS515B) – Assignment 1  
**Student Name:** ____________________   **USN:** ____________________  
**Semester / Section:** ____________________   **Faculty:** Prof. Pooja K

## 1. Introduction
Agriculture requires timely information about crop cultivation, soil preparation, irrigation, nutrient management, pests and farming practices. This project develops an AI-powered agricultural chatbot using the OpenAI API. It provides a conversational interface and supports English and Kannada interactions.

## 2. Problem Statement
Farmers may need quick, understandable answers to routine agricultural questions. Information can be scattered across sources or may not be available in a preferred language. This project provides a simple interface for asking agricultural questions and receiving AI-generated educational guidance.

## 3. Objectives
- Develop a user-friendly agricultural chatbot.
- Integrate an AI model using the OpenAI API.
- Answer questions about crops, irrigation, soil, fertilizers and pest management.
- Support Kannada and English conversations.
- Provide browser-based voice input.
- Store and retrieve chat history using SQLite.
- Allow users to clear a conversation and start a new one.

## 4. System Architecture
The farmer enters a question in the browser. JavaScript sends it to the Python Flask backend. Flask combines the current question with recent conversation context and sends it to the OpenAI Responses API. The answer is returned to the browser and both user and assistant messages are stored in SQLite.

**Architecture:** Farmer → HTML/CSS/JavaScript Interface → Flask Backend → OpenAI API → Flask Backend → Chat Interface. Flask Backend ↔ SQLite Chat History.

## 5. Tools and Technologies
- **Python:** Backend programming language.
- **Flask:** Web framework and API routes.
- **HTML:** Page structure.
- **CSS:** Responsive user interface.
- **JavaScript:** Chat interaction, history loading and voice input.
- **OpenAI API:** AI-generated conversational answers.
- **SQLite:** Local message storage.
- **VS Code:** Development environment.

## 6. Implementation Details
1. Flask loads configuration from a `.env` file.
2. The OpenAI API key remains on the server and is not exposed in browser JavaScript.
3. SQLite creates a `messages` table for conversation records.
4. `/api/chat` receives the question, loads recent context and calls the OpenAI Responses API.
5. The model instruction asks it to respond in the user's language and provide cautious agricultural information.
6. `/api/history` retrieves previous messages.
7. `/api/clear` deletes the selected conversation.
8. Browser speech recognition converts spoken Kannada into text when supported.

## 7. Results and Screenshots
After installing dependencies and configuring a valid API key, the application runs at `http://127.0.0.1:5000`.

**Insert your own screenshots after running the application:**
- Screenshot 1: Home page.
- Screenshot 2: English crop-guidance conversation.
- Screenshot 3: Kannada question and response.
- Screenshot 4: Voice input captured in the message box.
- Screenshot 5: Chat history and clear-chat feature.

Use screenshots from the actual running application; do not present illustrative images as execution evidence.

## 8. Conclusion
The AI Farmer Assistant demonstrates how an AI language model can be integrated into a web application. It provides an interface for agricultural questions, bilingual conversation, browser voice input and local chat history. It meets the assignment objective of developing a conversational AI application. It is an educational prototype; farmers should confirm important crop-protection and input-use decisions with qualified local agricultural experts.

## 9. Future Enhancements
- Upload crop images for preliminary disease and pest analysis.
- Add verified agricultural department and university information.
- Integrate weather and market prices from reliable sources.
- Add user login and cloud chat history.
- Add Kannada text-to-speech.
- Add location-aware crop calendars with user consent.

## 10. References
- OpenAI API documentation: https://platform.openai.com/docs/
- Flask documentation: https://flask.palletsprojects.com/
- Python documentation: https://docs.python.org/3/
- SQLite documentation: https://www.sqlite.org/docs.html

**Academic integrity:** Run the application, understand the code, add your own details and screenshots, and follow your faculty's submission requirements.
