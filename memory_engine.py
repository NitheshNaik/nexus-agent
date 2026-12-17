import os
import time
from dotenv import load_dotenv
from llama_index.core import (
    VectorStoreIndex, 
    SimpleDirectoryReader, 
    StorageContext, 
    load_index_from_storage, 
    Settings
)
from llama_index.llms.google_genai import GoogleGenAI
from llama_index.embeddings.google_genai import GoogleGenAIEmbedding

# 1. Setup Environment
load_dotenv()
api_key = os.getenv("GOOGLE_API_KEY")

if not api_key:
    raise ValueError("GOOGLE_API_KEY missing from .env.")

# 2. Configure Settings
Settings.llm = GoogleGenAI(
    model=os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite",
    api_key=api_key
)

# 2. Setup Active Embedding Model (NO 'models/' prefix)
Settings.embed_model = GoogleGenAIEmbedding(
    model_name="gemini-embedding-001", 
    api_key=api_key
)

Settings.embed_batch_size = 5 

def initialize_memory(data_path="./data"):
    storage_dir = "./storage"
    
    if not os.path.exists(data_path):
        os.makedirs(data_path)
        print(f" Created {data_path} folder. Place your documents inside.")
        return None

    # Re-index when there is no index yet, or when a document changed after it was built
    index_file = os.path.join(storage_dir, "docstore.json")
    newest = max((entry.stat().st_mtime for entry in os.scandir(data_path)), default=None)
    if newest is None:
        print(f" {data_path} is empty. Place your resume inside.")
        return None

    if not os.path.exists(index_file) or os.path.getmtime(index_file) < newest:
        print("---  Phase 1: Indexing New Memory ---")
        try:
            documents = SimpleDirectoryReader(data_path).load_data()
            index = VectorStoreIndex.from_documents(documents)
            
            # Persist for next time
            index.storage_context.persist(persist_dir=storage_dir)
            print(" Memory Indexed Successfully.")
        except Exception as e:
            print(f" Indexing Failed: {e}")
            return None
    else:
        print("---  Phase 1: Loading Existing Memory ---")
        storage_context = StorageContext.from_defaults(persist_dir=storage_dir)
        index = load_index_from_storage(storage_context)
    
    return index.as_query_engine()

if __name__ == "__main__":
    import time # Import the time module
    
    # DO NOT delete the storage folder this time!
    engine = initialize_memory()
    
    if engine:
        print("\n Pausing for 20 seconds to let Google's rate limits cool down...")
        time.sleep(20) # Forces the script to wait
        
        print("\n Verifying Nexus-Agent Memory...")
        try:
            query = "What tech stack is being used for the Nexus-Agent project?"
            response = engine.query(query)
            print(f"\n AI Response: {response}")
        except Exception as e:
            print(f"\n Query Error: {e}")