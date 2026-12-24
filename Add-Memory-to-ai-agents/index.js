import { ChatGroq } from "@langchain/groq"
import { tool } from "@langchain/core/tools";
import * as z from "zod"
import { ToolNode } from "@langchain/langgraph/prebuilt"
import { MessagesAnnotation, StateGraph } from "@langchain/langgraph";
import e from "express";
import "dotenv/config"
import { AIMessage } from "@langchain/core/messages";

const app = e()


app.use(e.json())
app.use(e.urlencoded({
    extended: true
}))

// this is custom tool
const add = tool(
    ({a,b})=>{ return a+b},
    {
        name:"add",
        description:"Add two numbers",
        schema: z.object(
            {
                a: z.number().describe("First number"),
                b: z.number().describe("Second number")
            }
        )
    }
)

const multiply = tool(
    ({a,b})=> a*b,
    {
        name:"multiply",
        description:"Multiply two numbers",
        schema: z.object({
            a: z.number().describe("First number"),
            b: z.number().describe("Second number")
        })
    }
)

const tools = [add,multiply]

const llm = new ChatGroq({
    model: "openai/gpt-oss-120b",
    temperature: 0,
}).bindTools(tools)


const toolNode = new ToolNode(tools)

const agentNode = async(state)=>{
    const result = await llm.invoke(
        state.messages
    )
    return {
        messages:[
            result
        ]
    }
}

const shoudContinue =(state)=>{
   const lastMessage = state.messages.at(-1);

  // Check if it's an AIMessage before accessing tool_calls
  if (!lastMessage || !AIMessage.isInstance(lastMessage)) {
    return "__end__";
  }

  // If the LLM makes a tool call, then perform an action
  if (lastMessage.tool_calls?.length) {
    return "tool_node";
  }

  // Otherwise, we stop (reply to the user)
  return "__end__";
}

const graph = new StateGraph(MessagesAnnotation)
.addNode("agent",agentNode)
.addNode("tool_node",toolNode)
.addEdge("__start__","agent")
.addConditionalEdges("agent",shoudContinue)
.addEdge("tool_node","agent")
.compile()

app.post("/chat",async(req,res)=>{
    const {prompt} = req.body
    const result = await graph.invoke({
        messages:[
            {
                role:"human",
                content:prompt
            }
        ]
    })
    console.log(result.messages)
    return res.json(result.messages.at(-1).content)
})

app.listen(5000,()=>{
    console.log("application is working on port",5000)
})