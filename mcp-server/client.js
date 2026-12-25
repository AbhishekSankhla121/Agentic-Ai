import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";


const client = new Client(
    {
        name:'client',
        version:"1.0.0"
    }
)

async function start(params) {
    const transport = new StdioClientTransport({
        command: process.execPath,
        args:["server.js"]
    })
    await client.connect(transport)
     const tools = await client.listTools();
    console.log(tools)

    const result = await client.callTool({
        name:"addition",
        arguments: {
        a: 10,
        b: 20
    }
    })
    console.log(result)
}

start()