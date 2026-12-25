import { ChatGroq } from "@langchain/groq"
import { interrupt, MemorySaver, StateGraph, StateSchema,Command} from "@langchain/langgraph";
import e from "express";
import "dotenv/config"
import * as z from "zod"
import {randomUUID} from "node:crypto"

const app = e()

const checkpointer = new MemorySaver()

app.use(e.json())
app.use(e.urlencoded({
    extended: true
}))


const model = new ChatGroq({
    model: "openai/gpt-oss-120b",
})


// custom state
const customState  = new StateSchema({
    prompt: z.string(),
    approvalRequires:z.boolean(),
    ai_response: z.string(),
    approved: z.boolean(),
    result:z.string()
})

const agent =async(state)=>{
    const result = await model.invoke([
        {
            role:"system",
            content:`
            you are helpful assistant.

            if user is greeting or asking normal question, 
            respond normally and set approvalRequires to false.

            if the request requires a sensitive external action,
            such as sending an email or deleting a file,
            set approvalRequires to true.

            return json with:
        {
            "response":"your response",
            "approvalRequires": true or false    
        }

            `
        },
        {
            role: "human",
            content: state.prompt
        }
    ])

    return {
        ai_response:JSON.parse(result.content).response,
        approvalRequires:JSON.parse(result.content).approvalRequires
    }
}

const approvalNode = async(state)=>{
    const approved = interrupt({
        message:"Do you want to approve this action?",
        prompt:state.prompt,
        ai_response: state.ai_response
    })
    return{
        approved: String(approved).trim().toLowerCase()==="yes"
    }
}

const actionNode = async(state)=>{
    if(state.approved){
        return {
           result: `approved ai response ${state.ai_response}`
        }
    }
    else{
        return {
            result: `action reject by human`
        }
    }
}

const shoudContinue= async(state)=>{
   if(state.approvalRequires){
    return "approval"
   }
   return "__end__"
}

const graph = new StateGraph(customState)
.addNode("agent",agent)
.addNode("approval",approvalNode)
.addNode("action",actionNode)
.addEdge("__start__","agent")
.addConditionalEdges("agent",shoudContinue)
.addEdge('approval',"action")
.addEdge("action","__end__").compile({
    checkpointer
})


app.post("/chat",async(req,res)=>{
    const {prompt} = req.body;
    const thread_id = randomUUID()
    const result = await graph.invoke({
        prompt
    },{
        configurable:{thread_id}
    }
)
    return res.json({
        thread_id,
        result: result.result,
        ai_response: result.ai_response
    })
})

app.post("/chat/resume",async(req,res)=>{
    const {thread_id,answer} = req.body;
    const ans = String(answer)
    const result = await graph.invoke( new Command({
        resume: ans
    }),{
        configurable:{
            thread_id
        }
    })
    return res.json({
        thread_id,
        result: result.result,
        ai: result.ai_response
    })
})


app.listen(5000,()=>{
    console.log("application is working on port",5000)
})